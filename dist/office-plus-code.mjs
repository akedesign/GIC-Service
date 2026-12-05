import olc from './vendor/office-location/open-location-code.mjs';

const badCode='กรุณาวาง Plus Code ของหมุดจาก Google Maps';
const moreDetail='ยังระบุหมุดเดียวไม่ได้ กรุณาเพิ่มชื่อแขวงหรือตำบลและจังหวัด หรือใช้ Plus Code แบบเต็ม';
const areaAsset=new URL('./vendor/office-location/thai-areas.json',import.meta.url);
let areaRows;

async function loadAreas(){
  if(!areaRows)areaRows=fetch(areaAsset).then(response=>{
    if(!response.ok)throw Error('โหลดข้อมูลพื้นที่ไม่สำเร็จ กรุณาลองอีกครั้ง');
    return response.json();
  }).catch(error=>{areaRows=null;throw error;});
  return areaRows;
}

function normalize(value){
  return value.normalize('NFKC').replace(/ํา/g,'ำ').toLowerCase()
    .replace(/กรุงเทพ(?:มหานคร|ฯ)?|กรุงเทพฯ|กทม\.?/g,'bangkok')
    .replace(/(?:ประเทศไทย|thailand|\b\d{5}\b)\s*$/g,'')
    .replace(/(?:แขวง|ตำบล|อำเภอ|จังหวัด|เขต)|(?:^|\s)[ตอจ]\.|\b(?:khwaeng|khet|tambon|amphoe|subdistrict|district|province)\b/gi,'')
    .replace(/[\s,，.ฯ-]+/g,'');
}

function matchingAreas(text,rows){
  const query=normalize(text.replace(/(?:ประเทศไทย|Thailand)\s*$/i,'').trim());
  const byId=new Map(rows.map(r=>[r[0],r]));
  return rows.filter(row=>{
    const id=row[0];
    let tails=new Set([query]);
    for(let length=id.length;length>=2;length-=2){
      const place=byId.get(id.slice(0,length));
      if(!place)continue;
      const names=[normalize(place[1]),normalize(place[2])].filter(Boolean);
      const next=new Set(length===id.length?[]:tails);
      for(const tail of tails)for(const name of names){
        if(tail.startsWith(name))next.add(tail.slice(name.length));
      }
      tails=next;
    }
    return tails.has('');
  });
}

export function codeForPoint(point){
  return olc.encode(point.latitude,point.longitude,11);
}
function pin(code){
  const area=olc.decode(code);
  return {plusCode:code,latitude:area.latitudeCenter,longitude:area.longitudeCenter};
}

export async function resolveOfficeCode(value,getAreas=loadAreas){
  const parts=String(value).normalize('NFKC').trim().match(/^([^\s,]+)(?:[\s,]+([\s\S]*))?$/);
  const code=parts?.[1]?.toUpperCase();
  if(!code || !olc.isValid(code) || code.length>16 || code.includes('0') || code.split('+')[1].length<2)
    throw Error(badCode);
  if(olc.isFull(code))return pin(code);
  if(!olc.isShort(code))throw Error(badCode);
  if(!parts[2]?.trim())throw Error('รหัสสั้นต้องมีชื่อพื้นที่ต่อท้าย กรุณาคัดลอกรหัสพร้อมชื่อพื้นที่จาก Google Maps');
  const matches=matchingAreas(parts[2],await getAreas());
  // Short codes repeat on a grid. Only accept a unique cell in the named area's bounds.
  const missing=8-code.indexOf('+'), step=20**(2-missing/2);
  const candidates=new Set();
  for(const [, , ,west,south,east,north] of matches){
    const nearest=pin(olc.recoverNearest(code,(south+north)/2,(west+east)/2));
    const lowLat=Math.ceil((south-nearest.latitude)/step),highLat=Math.floor((north-nearest.latitude)/step);
    const lowLng=Math.ceil((west-nearest.longitude)/step),highLng=Math.floor((east-nearest.longitude)/step);
    if(lowLat>highLat || lowLng>highLng)continue;
    if(lowLat!==highLat || lowLng!==highLng)throw Error(moreDetail);
    const full=olc.encode(nearest.latitude+lowLat*step,nearest.longitude+lowLng*step,nearest.plusCode.length-1);
    candidates.add(full);
    if(candidates.size>1)throw Error(moreDetail);
  }
  if(candidates.size!==1)throw Error(moreDetail);
  return pin([...candidates][0]);
}
