export const okResponse = {
  routes: [{
    result_code: 0,
    result_msg: '길찾기 성공',
    summary: { distance: 32000, duration: 2400, fare: { taxi: 41000, toll: 3000 } },
    sections: [{ roads: [{ vertexes: [126.9, 37.5, 127.0, 37.6] }] }],
  }],
}
export const failResponse = { routes: [{ result_code: 104, result_msg: '출발지와 도착지가 너무 가까움' }] }
