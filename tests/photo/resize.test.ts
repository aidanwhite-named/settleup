import { fitWithin } from '../../src/photo/resize'

test('fitWithin shrinks the long side to max', () => {
  expect(fitWithin(4000, 3000, 1600)).toEqual({ w: 1600, h: 1200 })
  expect(fitWithin(3000, 4000, 1600)).toEqual({ w: 1200, h: 1600 })
})

test('fitWithin keeps small images', () => {
  expect(fitWithin(800, 600, 1600)).toEqual({ w: 800, h: 600 })
})
