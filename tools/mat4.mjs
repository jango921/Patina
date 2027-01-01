// Minimal column-major 4x4 matrix helpers (glTF/Three convention).
export function compose(t, q, s) {
  const [x, y, z, w] = q, [sx, sy, sz] = s;
  const x2 = x+x, y2 = y+y, z2 = z+z;
  const xx = x*x2, xy = x*y2, xz = x*z2, yy = y*y2, yz = y*z2, zz = z*z2;
  const wx = w*x2, wy = w*y2, wz = w*z2;
  return [
    (1-(yy+zz))*sx, (xy+wz)*sx, (xz-wy)*sx, 0,
    (xy-wz)*sy, (1-(xx+zz))*sy, (yz+wx)*sy, 0,
    (xz+wy)*sz, (yz-wx)*sz, (1-(xx+yy))*sz, 0,
    t[0], t[1], t[2], 1,
  ];
}
export function multiply(a, b) { // a*b, both column-major
  const o = new Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    o[c*4+r] = a[r]*b[c*4] + a[4+r]*b[c*4+1] + a[8+r]*b[c*4+2] + a[12+r]*b[c*4+3];
  }
  return o;
}
export function invert(m) {
  const [m00,m01,m02,m03,m10,m11,m12,m13,m20,m21,m22,m23,m30,m31,m32,m33] = m;
  const b00=m00*m11-m01*m10, b01=m00*m12-m02*m10, b02=m00*m13-m03*m10, b03=m01*m12-m02*m11,
        b04=m01*m13-m03*m11, b05=m02*m13-m03*m12, b06=m20*m31-m21*m30, b07=m20*m32-m22*m30,
        b08=m20*m33-m23*m30, b09=m21*m32-m22*m31, b10=m21*m33-m23*m31, b11=m22*m33-m23*m32;
  let det = b00*b11-b01*b10+b02*b09+b03*b08-b04*b07+b05*b06;
  if (!det) return null; det = 1/det;
  return [
    (m11*b11-m12*b10+m13*b09)*det, (m02*b10-m01*b11-m03*b09)*det, (m31*b05-m32*b04+m33*b03)*det, (m22*b04-m21*b05-m23*b03)*det,
    (m12*b08-m10*b11-m13*b07)*det, (m00*b11-m02*b08+m03*b07)*det, (m32*b02-m30*b05-m33*b01)*det, (m20*b05-m22*b02+m23*b01)*det,
    (m10*b10-m11*b08+m13*b06)*det, (m01*b08-m00*b10-m03*b06)*det, (m30*b04-m31*b02+m33*b00)*det, (m21*b02-m20*b04-m23*b00)*det,
    (m11*b07-m10*b09-m12*b06)*det, (m00*b09-m01*b07+m02*b06)*det, (m31*b01-m30*b03-m32*b00)*det, (m20*b03-m21*b01+m22*b00)*det,
  ];
}
