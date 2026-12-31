// 纯几何工具：轴对齐碰撞盒与俯视圆的推挤，便于单元测试。
export function makeBox(x, z, halfW, halfD, y0 = 0, y1 = 3) {
  return { minX: x - halfW, maxX: x + halfW, minZ: z - halfD, maxZ: z + halfD, y0, y1 }
}

export function clampToBox(value, min, max) {
  return Math.min(Math.max(value, min), max)
}

export function circleHitsBox(px, pz, radius, box) {
  const cx = clampToBox(px, box.minX, box.maxX)
  const cz = clampToBox(pz, box.minZ, box.maxZ)
  const dx = px - cx
  const dz = pz - cz
  return dx * dx + dz * dz < radius * radius
}

// 将圆从所有盒子里推出来；圆心陷入盒子时沿最浅方向弹出。
export function resolveCircle(px, pz, radius, boxes, maxStep = 0.35) {
  let x = px
  let z = pz
  for (let pass = 0; pass < 2; pass++) {
    for (const box of boxes) {
      if (!circleHitsBox(x, z, radius, box)) continue
      const cx = clampToBox(x, box.minX, box.maxX)
      const cz = clampToBox(z, box.minZ, box.maxZ)
      const dx = x - cx
      const dz = z - cz
      const dist = Math.hypot(dx, dz)
      if (dist > 1e-6) {
        const push = radius - dist
        x += (dx / dist) * push
        z += (dz / dist) * push
      } else {
        const toLeft = x - box.minX + radius
        const toRight = box.maxX - x + radius
        const toFront = z - box.minZ + radius
        const toBack = box.maxZ - z + radius
        const min = Math.min(toLeft, toRight, toFront, toBack)
        if (min === toLeft) x = box.minX - radius
        else if (min === toRight) x = box.maxX + radius
        else if (min === toFront) z = box.minZ - radius
        else z = box.maxZ + radius
      }
    }
  }
  const total = Math.hypot(x - px, z - pz)
  if (total > maxStep) {
    x = px + ((x - px) / total) * maxStep
    z = pz + ((z - pz) / total) * maxStep
  }
  return { x, z }
}
