import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// Taman tersusun dari ratusan mesh kecil (balok, tiang, genteng) yang masing-masing punya material
// sendiri, jadi tiap frame butuh ratusan draw call. Fungsi ini menggabungkan mesh yang diam dan
// jenis materialnya sama (kekasaran, kilap, tekstur, dst.) menjadi satu mesh per potongan area.
// Warna yang berbeda tetap terjaga karena disimpan per titik (vertex color).
//
// Tidak ikut digabung: objek yang ditandai userData.dynamic (atau berada di dalamnya), objek yang
// bisa diklik, teks, InstancedMesh/SkinnedMesh, material transparan atau shader khusus, dan
// objek yang sedang tersembunyi.
// Mengembalikan fungsi untuk membatalkan penggabungan.

const PLAIN = new Set(['MeshStandardMaterial', 'MeshBasicMaterial', 'MeshLambertMaterial', 'MeshPhongMaterial', 'MeshPhysicalMaterial'])
const DEFAULT_COMPILE = THREE.Material.prototype.onBeforeCompile
const CHUNK = 24 // ukuran potongan area (meter), supaya frustum culling tetap bekerja
const inv = new THREE.Matrix4()
const m = new THREE.Matrix4()
const center = new THREE.Vector3()

function skip(o, root) {
  for (let x = o; x && x !== root; x = x.parent) {
    if (!x.visible || x.userData.dynamic || x.__r3f?.eventCount) return true
  }
  return false
}

// warna tidak masuk kunci (kecuali material sudah memakai vertex color): disimpan per titik
function materialKey(mat) {
  const id = (t) => t?.uuid ?? '-'
  return [
    mat.type, mat.vertexColors ? mat.color?.getHexString() : '', mat.emissive?.getHexString(), mat.emissiveIntensity,
    mat.roughness, mat.metalness, id(mat.map), id(mat.normalMap), id(mat.emissiveMap), id(mat.roughnessMap),
    mat.side, mat.toneMapped, mat.fog, mat.flatShading, mat.vertexColors, mat.wireframe,
    mat.depthWrite, mat.depthTest, mat.alphaTest, mat.envMapIntensity, mat.polygonOffset,
    mat.clearcoat, mat.clearcoatRoughness, mat.transmission, mat.ior, mat.sheen, mat.specularIntensity,
  ].join('|')
}

function prepare(geo, matrix, color) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone()
  const keep = color ? ['position', 'normal', 'uv'] : ['position', 'normal', 'uv', 'color']
  for (const k of Object.keys(g.attributes)) if (!keep.includes(k)) g.deleteAttribute(k)
  if (!g.attributes.normal) g.computeVertexNormals()
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2))
  if (color) {
    const n = g.attributes.position.count
    const arr = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) { arr[i * 3] = color.r; arr[i * 3 + 1] = color.g; arr[i * 3 + 2] = color.b }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3))
  }
  g.morphAttributes = {}
  g.clearGroups()
  return g.applyMatrix4(matrix)
}

export function mergeStatic(root) {
  if (!root) return () => {}
  root.updateMatrixWorld(true)
  inv.copy(root.matrixWorld).invert()
  const groups = new Map()
  root.traverse((o) => {
    if (o.constructor !== THREE.Mesh || o.userData.merged) return
    const mat = o.material
    if (!mat || Array.isArray(mat) || !PLAIN.has(mat.type) || mat.transparent) return
    if (mat.onBeforeCompile !== DEFAULT_COMPILE || o.geometry.morphAttributes.position) return
    if (skip(o, root)) return
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere()
    center.copy(o.geometry.boundingSphere.center).applyMatrix4(o.matrixWorld)
    const key = [materialKey(mat), o.castShadow, o.receiveShadow, o.renderOrder,
      Math.floor(center.x / CHUNK), Math.floor(center.z / CHUNK)].join('#')
    const list = groups.get(key) ?? []
    list.push(o)
    groups.set(key, list)
  })

  const added = []
  const hidden = []
  const materials = []
  for (const list of groups.values()) {
    if (list.length < 2) continue
    const first = list[0]
    const base = first.material
    // warna berbeda-beda → pakai vertex color dengan salinan material berwarna putih
    const tint = !base.vertexColors && list.some((o) => !o.material.color.equals(base.color))
    const geos = list.map((o) => prepare(o.geometry, m.multiplyMatrices(inv, o.matrixWorld), tint ? o.material.color : null))
    const geometry = mergeGeometries(geos)
    geos.forEach((g) => g.dispose())
    if (!geometry) continue
    geometry.computeBoundingSphere()
    let material = base
    if (tint) {
      material = base.clone()
      material.color.set('#ffffff')
      material.vertexColors = true
      materials.push(material)
    }
    const mesh = new THREE.Mesh(geometry, material)
    mesh.castShadow = first.castShadow
    mesh.receiveShadow = first.receiveShadow
    mesh.renderOrder = first.renderOrder
    mesh.userData.merged = true
    root.add(mesh)
    added.push(mesh)
    list.forEach((o) => { o.visible = false; hidden.push(o) })
  }

  return () => {
    added.forEach((mesh) => { root.remove(mesh); mesh.geometry.dispose() })
    hidden.forEach((o) => { o.visible = true })
    materials.forEach((mat) => mat.dispose())
  }
}
