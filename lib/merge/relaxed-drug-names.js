// T152: tên thuốc hay gặp trong tiền sử mà COMMON_DRUG_NAMES chưa có. Danh sách RIÊNG cho phần nới "tăng <tên bệnh>"
// (new-order-intent.js): không làm đổi việc nhận diện thuốc ở các bộ chặn khác. Viết chữ thường, không dấu.
export const RELAXED_DRUG_NAMES = new Set(
  (
    "lisinopril enalapril captopril ramipril perindopril fosinopril quinapril benazepril " +
    "valsartan telmisartan irbesartan candesartan olmesartan " +
    "rosuvastatin simvastatin pravastatin lovastatin fluvastatin pitavastatin " +
    "metoprolol propranolol atenolol nebivolol " +
    "nifedipin nifedipine felodipin felodipine lercanidipin lercanidipine nicardipin nicardipine " +
    "sitagliptin vildagliptin linagliptin saxagliptin empagliflozin dapagliflozin canagliflozin " +
    "esomeprazol esomeprazole pantoprazol pantoprazole lansoprazol lansoprazole rabeprazol rabeprazole " +
    "ampicillin cloxacillin azithromycin clarithromycin erythromycin ciprofloxacin levofloxacin moxifloxacin ofloxacin " +
    // Vòng soát 2: các tên bản trước T152 nhận theo đuôi. Chẹn canxi, ức chế men chuyển/thụ thể, mỡ máu, chẹn beta
    "levamlodipin levamlodipine benidipin benidipine cilnidipin cilnidipine lacidipin lacidipine manidipin " +
    "manidipine nimodipin nimodipine nitrendipin nitrendipine nisoldipin nisoldipine isradipin isradipine " +
    "barnidipin barnidipine azelnidipin efonidipin clevidipine imidapril trandolapril zofenopril cilazapril " +
    "moexipril delapril eprosartan azilsartan mevastatin acebutolol pindolol timolol nadolol esmolol carteolol " +
    "betaxolol celiprolol oxprenolol " +
    // Kháng sinh, kháng nấm
    "nystatin penicillin benzylpenicillin phenoxymethylpenicillin oxacillin piperacillin dicloxacillin " +
    "flucloxacillin ticarcillin nafcillin sultamicillin bacampicillin roxithromycin spiramycin vancomycin " +
    "clindamycin lincomycin gentamycin tobramycin streptomycin neomycin kanamycin netilmycin josamycin " +
    "midecamycin fosfomycin daptomycin bleomycin mitomycin norfloxacin pefloxacin gatifloxacin sparfloxacin " +
    "lomefloxacin gemifloxacin sitafloxacin prulifloxacin nadifloxacin delafloxacin " +
    // Đái tháo đường, ức chế bơm proton
    "alogliptin anagliptin gemigliptin teneligliptin trelagliptin omarigliptin evogliptin ertugliflozin " +
    "luseogliflozin ipragliflozin tofogliflozin sotagliflozin dexlansoprazol dexlansoprazole ilaprazol ilaprazole"
  ).split(" "),
);
