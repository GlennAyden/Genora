import {prototypeMessage} from './canvas-model.mjs'
import {statusLabel} from './ui-status.mjs'

// Translate generated diagnostics at the display boundary. Do not pass Markdown,
// authored explanations, or stored values through this formatter.
const messages={
 'Bagian tujuan tidak ditemukan':'Heading not found',
 'Berkas tidak ditemukan':'File not found in this scope',
 'Sertakan dokumen ini dengan --reference':'Include this document explicitly with --reference',
 'Lampiran harus berada di folder dokumen dan memakai format gambar atau PDF':'Only images and PDFs in the document scope are allowed',
 'Gunakan tautan relatif':'Use a relative link',
 'Lampiran tidak dapat dibaca':'Attachment unreadable',
 'Lampiran tidak valid':'Invalid attachment',
 'Sumber lama. Hanya relasi yang dapat dikenali yang ditampilkan.':'Legacy project. Only recognized relationships are shown.',
 'Belum ada indeks sebelumnya untuk membandingkan revisi.':'No previous index to compare revisions.',
 'Periksa folder .genora':'Check the .genora folder.',
 'Indeks harus berupa file biasa':'The index must be a regular file.',
 'Indeks berasal dari proyek lain.':'The index belongs to another project.',
 'Batas pemindaian aset tercapai atau ada berkas bersama. Periksa manual.':'The scan reached its limit or found shared files. Review assets manually.',
 'Masalah':'Problem',
 'Hasil yang dituju':'Intended outcome',
 'Batas lingkup':'Scope',
 'Dependensi':'Dependencies',
 'Keputusan utama':'Key decision',
 'Kontrak atau alasan pengecualian':'Contract or reason for exemption',
 'Dokumentasi terbaru':'Updated documentation',
 'Risiko sisa':'Residual risk',
 'Pengguna atau pemicu sistem':'Users or system trigger',
 'Kriteria tiap kebutuhan':'Acceptance criteria for each requirement',
 'Implementasi dengan bukti':'Implementation evidence',
 'Pengujian kriteria':'Acceptance tests',
 'Perbaikan review':'Changes requested in review',
 'Kasus regresi':'Regression test case',
 'Jenis tes otomatis':'Automated test type',
 'Alasan tes lintas komponen':'Rationale for cross-component testing',
 'Pemicu bug':'Bug trigger',
 'Perintah tes':'Test command',
 'Berkas tes permanen':'Permanent test file',
 'Lokasi tes':'Test location',
 'Bukti lulus terbaru':'Latest passing evidence',
 'Bukti belum dilampirkan':'No evidence attached',
 'Tinjau aturan yang berbeda dari kasus terpetakan':'Review rules that conflict with mapped cases',
 'Belum ada kasus terpetakan':'No test cases mapped',
 'Pengujian wajib belum dijalankan':'Required test not run',
 'Lokasi perubahan tidak dapat ditelusuri.':'Cannot trace the change location.',
 'Belum ada ID atau berkas perubahan yang dapat ditelusuri.':'No changed IDs or files to trace.',
 'Dependensi kode belum dipetakan. Periksa pemanggil secara manual.':'Code dependencies are unmapped. Check callers manually.',
 'Impor paket dan alias belum ditelusuri.':'Package imports and aliases have not been traced.',
 'Sebagian impor lokal atau bahasa belum dapat ditelusuri.':'Some local imports or languages could not be traced.',
 'Ada sumber yang belum tersedia atau di luar profil kode.':'Some sources are missing or outside the code profile.',
 'Tidak ada kasus terhubung yang dapat dipastikan. Periksa pemetaan pengujian.':'No linked tests confirmed. Check the test mappings.',
 'Lokasi tes di luar cakupan atau tidak dapat diperiksa.':'The test location is out of scope or inaccessible.',
 'Sebagian berkas kosong, tidak terbaca, atau berupa tautan.':'Some files are empty, unreadable, or links.',
 'Gunakan laporan JSON lokal dari Istanbul atau Jest.':'Use a local Istanbul or Jest JSON report.',
 'Berkas laporan tidak ditemukan.':'Report file not found.',
 'Revisi kode atau revisi laporan belum ditetapkan.':'The code or report revision is missing.',
 'Revisi laporan berbeda dari revisi kode.':'The report revision differs from the code revision.',
 'Ringkasan alat untuk revisi yang dinyatakan.':'Tool summary for the declared revision.',
 'Jest hanya menambah inventaris berkas. Hasil kasus mengikuti bukti pelaksanaan.':'Jest adds files to the inventory. Case results come from test run evidence.',
 'Periksa lokasi, isi JSON, dan ukuran laporan (maksimal 8 MiB).':'Check the report path, JSON contents, and size (up to 8 MiB).',
 'Sebagian folder tidak dapat dibaca.':'Some directories could not be read.',
 'Penemuan otomatis mengikuti pola nama berkas. Belum semua bahasa, nama khusus, dan tes di dalam kode dapat dikenali.':'Automatic discovery uses filename patterns and may miss custom names, inline tests, or unsupported languages.',
 'Pemindaian otomatis memerlukan proyek .room berskema. Keberadaan tes lain belum diketahui.':'Automatic discovery requires a .room project with a schema. Other tests may exist.',
 'Impor eksplisit dari paket dan deklarasi yang dipetakan. Tanpa wildcard atau resolusi Gradle.':'Explicit imports from mapped packages and declarations. Wildcards and Gradle resolution are excluded.',
 'URI lokal dari import, export dan part. Tanpa package, impor kondisional atau generator.':'Local import, export, and part URIs. Packages, conditional imports, and generators are excluded.',
 'Impor modul tunggal dan relatif. Tanpa sys.path, impor dinamis atau lingkungan virtual.':'Single-module and relative imports. sys.path, dynamic imports, and virtual environments are excluded.',
 'Namespace unik dan using static. Tanpa resolusi assembly, alias atau kode hasil generator.':'Unique namespaces and using static. Assembly resolution, aliases, and generated code are excluded.',
 'mod dan use sederhana. Tanpa makro, grup, fitur kondisional atau resolusi Cargo.':'Simple mod and use statements. Macros, groups, conditional features, and Cargo resolution are excluded.',
 'Impor statis melalui esbuild. Tanpa resolusi paket eksternal atau alias.':'Static imports via esbuild. External packages and aliases are not resolved.',
 'Format belum didukung.':'Unsupported format.',
 'Ukuran di atas 1 MiB':'File exceeds 1 MiB',
 'Tidak dapat membaca impor':'Cannot read imports',
 'Tautkan implementasi yang sudah diverifikasi':'Link a verified implementation',
 'Kemampuan proyek belum ditentukan':'Project capabilities not specified',
 'bukti hilang':'missing evidence',
 'bukti kedaluwarsa':'outdated evidence',
 'jenis bukti tidak sesuai':'evidence type mismatch',
 'integrasi memerlukan bukti yang masih berlaku':'integration requires current evidence',
 'bukti perlu ditinjau ulang':'review the evidence',
 'referensi bukti belum ditemukan':'evidence reference not found',
 'isi bukti berubah':'evidence contents changed',
 'tentukan penanganan konflik sinkronisasi':'specify how to resolve sync conflicts',
 'jelaskan lifecycle integrasi OS':'describe the OS integration lifecycle',
 'Done memerlukan evidenceIds':'Done requires evidenceIds',
 'transisi tidak sah':'invalid transition',
 'catat alasan transisi':'record the reason for the transition',
 'transisi perlu fitur terdampak':'link an affected feature to the transition',
 'ukuran khusus perlu catatan':'add a note for the custom dimensions',
 'metode atau path API belum ditentukan':'API method or path missing',
 'tes regresi permanen belum dipetakan.':'no permanent regression test mapped.'
}

// Match complete templates only. Captured identifiers, paths, and project text
// stay verbatim, including any words that also happen to be UI terms.
const templates=[
 [/^Indeks bukan milik generator\. Periksa (.+)$/,'Unexpected index format. Check $1'],
 [/^Kontrak ([\w-]+)$/,'Contract $1'],
 [/^Integrasi ([\w-]+)$/,'Integration $1'],
 [/^Temuan ([\w-]+)$/,'Finding $1'],
 [/^Pengujian target (.+) · ([\w-]+)$/,'Target testing for $1 · $2'],
 [/^Pengujian wajib ([\w-]+) · (.+)$/,(_,kind,state)=>'Required test · '+kind+' · '+statusLabel(state)],
 [/^Bukti lulus (.+) · (.+) · (.+)$/,'Passing evidence for $1 · $2 · $3'],
 [/^Revisi berbeda dari (.+)$/,'Revision differs from $1'],
 [/^Kriteria tanpa pemetaan · (.+)$/,'Unmapped criteria · $1'],
 [/^Kriteria tanpa kasus · (.+)$/,'Criteria without tests · $1'],
 [/^ID tanpa pemetaan · (.+)$/,'Unmapped ID · $1'],
 [/^Berkas tanpa pemetaan · (.+)$/,'Unmapped file · $1'],
 [/^Relasi perubahan → ([\w-]+)$/,'Change link → $1'],
 [/^Regresi ([\w-]+(?:, [\w-]+)*) · (.+)$/,(_,ids,route)=>'Regression '+ids+' · '+route.replace(/^Relasi perubahan → ([\w-]+)$/,'Change link → $1')],
 [/^(.+) · periksa hasil dan bukti wajib$/,(_,state)=>statusLabel(state)+' · check results and required evidence'],
 [/^Inventaris dibatasi hingga (\d+) berkas\. Lengkapi pemetaan secara eksplisit\.$/,'Inventory limited to $1 files. Add missing mappings explicitly.'],
 [/^Hanya (\d+) laporan pertama yang diperiksa\.$/,'Only the first $1 reports were checked.'],
 [/^Pencarian dibatasi hingga (\d+) tingkat direktori\.$/,'Search limited to $1 directory levels.'],
 [/^Pencarian dibatasi hingga (\d+) entri direktori\.$/,'Search limited to $1 directory entries.'],
 [/^Bahasa atau format belum didukung · (.+)$/,(_,ext)=>'Unsupported language or format · '+(ext==='tanpa ekstensi'?'no extension':ext)],
 [/^Periksa konflik dengan ([\w-]+) · (.+)$/,'Check for a conflict with $1 · $2'],
 [/^Berkas belum ditemukan · (.+)$/,'File not found · $1'],
 [/^Di luar profil direktori · (.+)$/,'Outside the directory profile · $1'],
 [/^Periksa lokasi tes · (.+)$/,'Check test location · $1'],
 [/^Di luar akar ([\w-]+) · (.+)$/,'Outside the $1 root · $2'],
 [/^Tidak dapat membaca impor · (.+)$/,'Cannot read imports · $1'],
 [/^Impor di luar profil · (.+)$/,'Import outside the profile · $1'],
 [/^Gunakan kontrak publik target · (.+)$/,'Use the target’s public contract · $1'],
 [/^Periksa arah dependensi · (.+)$/,'Check dependency direction · $1'],
 [/^Gunakan ekspor publik · (.+)$/,'Use a public export · $1'],
 [/^Siklus modul · (.+)$/,'Module cycle · $1'],
 [/^aset tidak ditemukan · (.+)$/,'asset not found · $1'],
 [/^berkas kode belum ditemukan (.+)$/,'source file not found · $1'],
 [/^tahap (.+) memerlukan peninjauan kesiapan$/,'review readiness for the $1 stage'],
 [/^periksa distribusi (.+)$/,'check distribution · $1'],
 [/^lengkapi ([\w-]+)$/,'complete $1'],
 [/^awalan yang disarankan ([\w-]+)$/,'suggested prefix · $1'],
 [/^status ([\w-]+) tidak dikenal · (.+)$/,'unknown $1 status · $2'],
 [/^tahap tidak dikenal (.+)$/,'unknown stage · $1'],
 [/^riwayat ([\w-]+) terputus$/,'gap in $1 history'],
 [/^kondisi belum dipetakan (.+)$/,'unmapped state · $1'],
 [/^jelaskan kondisi khusus (.+)$/,'describe custom state · $1'],
 [/^prasyarat lama tidak ditemukan ([\w-]+)$/,'missing legacy prerequisite · $1']
]

function translate(text){
 if(Object.hasOwn(messages,text))return messages[text]
 for(const [pattern,replacement] of templates){
  if(pattern.test(text))return text.replace(pattern,replacement)
 }
 return statusLabel(prototypeMessage(text))
}

function regression(text,separator){
 // A target-specific proof contains its own device and environment separators.
 const parts=text.split(separator)
 const first=parts.findIndex(x=>x.startsWith('Bukti lulus '))
 if(first<0)return parts.map(translate).join(separator)
 const labels=parts.slice(0,first).map(translate)
 const proofs=parts.slice(first).join(separator).split(/, (?=Bukti lulus )| · (?=Bukti lulus )/).map(translate)
 return [...labels,...proofs].join(separator)
}

export function diagnostic(text){
 if(typeof text!=='string')return text
 const tagged=text.match(/^([\w-]+) · (.+)$/)
 if(tagged){
  const [,id,detail]=tagged
  if(detail.startsWith('regresi belum terbukti · ')){
   return id+' · regression unverified · '+regression(detail.slice('regresi belum terbukti · '.length),', ')
  }
  const message=translate(detail)
  if(message!==detail)return id+' · '+message
 }
 if(/^(Kasus regresi|Jenis tes otomatis|Alasan tes lintas komponen|Pemicu bug|Perintah tes|Berkas tes permanen|Lokasi tes|Bukti lulus terbaru) · /.test(text))return regression(text,' · ')
 return translate(text)
}

