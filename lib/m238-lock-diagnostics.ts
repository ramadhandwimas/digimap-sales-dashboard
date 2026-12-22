type LockAssessment = {message:string;status:number};
export async function assessRejectedLock(
  label:string,key:string,status:number,readMetadata:()=>Promise<Response>,now=Date.now()
):Promise<LockAssessment>{
  const failure=(error:number):LockAssessment=>{
    if(error===401||error===403)return {message:`Akses Google Sheets untuk ${label} ditolak. Minta pengelola memeriksa izin akun dashboard.`,status:503};
    if(error===429)return {message:`Kuota Google Sheets untuk ${label} sedang penuh. Coba lagi beberapa saat.`,status:503};
    return {message:`Kunci ${label} tidak dapat diverifikasi (Google Sheets ${error}). Tidak ada transaksi baru yang dikirim.`,status:503};
  };
  if(status!==400&&status!==409)return failure(status);
  try{
    const response=await readMetadata();
    if(!response.ok)return failure(response.status);
    const data=await response.json() as {metadataKey?:string;metadataValue?:string};
    if(data.metadataKey!==key)return failure(status);
    const token=data.metadataValue??"";
    const timestamp=/^\d{13}:/.test(token)?Number(token.split(":")[0]):NaN;
    if(Number.isFinite(timestamp)&&timestamp<=now&&now-timestamp<15*60_000)
      return {message:`${label} sedang diproses. Tunggu proses selesai sebelum mencoba lagi.`,status:409};
    return {message:`Kunci ${label} dari proses sebelumnya belum terverifikasi. Cek hasil simpan sebelum mengulang.`,status:409};
  }catch{return {message:`Status kunci ${label} belum bisa diperiksa. Jangan ulangi penyimpanan sebelum statusnya jelas.`,status:503};}
}
