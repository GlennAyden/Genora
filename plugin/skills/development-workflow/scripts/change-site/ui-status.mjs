import {taskLabels} from './task-state.mjs'
// Stored review states and test results retain their existing wire values.
const labels={
 ...taskLabels,
 "Belum diperiksa": "Not checked",
 "Sedang ditinjau": "In review",
 "Lulus": "Passed",
 "Perlu perbaikan": "Needs changes",
 "Tidak berlaku": "Not applicable",
 "Perlu ditinjau ulang": "Needs review",
 "Perlu definisi": "Needs definition",
 "Adaptasi": "Adaptation",
 "Belum diketahui": "Unknown",
 "Belum dijalankan": "Not run",
 "Gagal": "Failed",
 "Perlu diuji ulang": "Retest required",
 "Sebagian": "Partial",
 "Terverifikasi": "Verified",
 "Belum terverifikasi": "Unverified",
 "Berkas belum terkonfirmasi": "File not confirmed",
 "Belum dibuat": "Not created",
 "Pemetaan belum lengkap": "Incomplete mapping",
 "Periksa kebijakan": "Check policy",
 "Belum ada": "None yet",
 "Perlu ditinjau": "Needs review",
 "Belum dimulai": "Not started",
 "Belum diuji": "Not tested",
 "Perlu verifikasi": "Needs verification"
}
export const statusLabel=value=>Object.hasOwn(labels,value)?labels[value]:value

export function countLabel(n,one,many=one+'s'){
 return n+' '+(n===1?one:many)
}
