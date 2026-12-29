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
    "ampicillin cloxacillin azithromycin clarithromycin erythromycin ciprofloxacin levofloxacin moxifloxacin ofloxacin"
  ).split(" "),
);
