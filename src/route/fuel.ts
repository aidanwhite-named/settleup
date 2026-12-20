/** 유류비 = 거리(km) ÷ 연비(km/L) × 리터당 유가, 원 단위 반올림 */
export function fuelCost(distanceM: number, pricePerL: number, kmPerL: number): number {
  if (kmPerL <= 0) return 0
  return Math.round((distanceM / 1000 / kmPerL) * pricePerL)
}
