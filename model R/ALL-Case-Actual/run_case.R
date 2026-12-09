source("risk_model.R", encoding = "UTF-8")
source("case_model.R", encoding = "UTF-8")

write_excel_csv <- function(data, path) {
  # Excel detects UTF-8 reliably when the CSV starts with its byte-order mark.
  rows <- capture.output(write.csv(data, row.names = FALSE, na = ""))
  connection <- file(path, open = "wb")
  on.exit(close(connection), add = TRUE)
  writeBin(as.raw(c(239, 187, 191)), connection)
  writeLines(enc2utf8(rows), connection, sep = "\r\n", useBytes = TRUE)
}

args <- commandArgs(trailingOnly = TRUE)
if (!(length(args) %in% c(2L, 3L))) {
  stop("Usage: Rscript run_case.R <monthly CSV> <initial cash> [output folder]")
}
data <- read.csv(args[1L], fileEncoding = "UTF-8-BOM")
initial_cash <- suppressWarnings(as.numeric(args[2L]))
output <- if (length(args) == 3L) args[3L] else "case-results"
result <- case_cashflow(data, initial_cash)

dir.create(output, recursive = TRUE, showWarnings = FALSE)
write_excel_csv(result$monthly, file.path(output, "case_monthly.csv"))
write_excel_csv(result$summary, file.path(output, "case_summary.csv"))
cat(sprintf("Calculated %s confirmed month(s). Results in %s.\n", result$summary$calculated_months, output))
