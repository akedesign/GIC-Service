import {validPoint} from './checkin-rules.mjs?v=462';

export async function capturePosition(geolocation, secureContext) {
  if (!secureContext || !geolocation) throw Error('ยังไม่ได้พิกัด กรุณาเปิดเว็บผ่าน HTTPS ใน Safari หรือ Chrome และอนุญาตตำแหน่ง');
  const position = await new Promise((resolve, reject) => {
    geolocation.getCurrentPosition(resolve, error => {
      const detail = error.code === 1 ? 'กรุณาอนุญาตตำแหน่งให้เว็บไซต์นี้ในการตั้งค่าเบราว์เซอร์' :
        error.code === 3 ? 'หมดเวลารอตำแหน่ง กรุณาลองอีกครั้ง' : 'มือถือหาตำแหน่งไม่ได้ กรุณาตรวจสอบว่าบริการตำแหน่งเปิดอยู่';
      reject(Error('ยังไม่ได้พิกัด · ' + detail));
    }, {enableHighAccuracy:true, maximumAge:0, timeout:15000});
  });
  if (!validPoint(position.coords)) throw Error('ยังไม่ได้พิกัด กรุณาลองอีกครั้ง');
  const {latitude, longitude, accuracy} = position.coords;
  return {latitude, longitude, accuracy};
}
