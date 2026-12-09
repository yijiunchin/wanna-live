source("risk_model.R", encoding = "UTF-8")

args <- commandArgs(trailingOnly = TRUE)
if (length(args) > 2L) {
  stop("Usage: Rscript run.R [monthly_input.csv] [output_folder]")
}
is_baseline <- length(args) == 0L
input_file <- if (is_baseline) "inputs/monthly_demo.csv" else args[1L]
out <- if (length(args) == 2L) args[2L] else if (is_baseline) "results" else "custom-results"
flows <- read.csv(input_file, fileEncoding = "UTF-8-BOM")
inputs <- read.csv("inputs/baseline_settings.csv")
initial_cash <- inputs$initial_cash[1L]
benefit <- inputs$benefit[1L]
early <- inputs$early_month[1L]
late <- inputs$late_month[1L]
validate_whole(initial_cash, 0, Inf, "initial cash")
if (is_baseline) {
  expected <- read.csv("inputs/excel_benchmark.csv")
  checked <- verify_excel(flows, expected, initial_cash, benefit, early, late)
  cat(sprintf("Excel benchmark: %d month-end balances matched.\n", checked))
}

scenarios <- read.csv("inputs/demo_weights.csv")
validate_weights(scenarios$independent_bp, nrow(scenarios))
validate_weights(scenarios$clustered_bp, nrow(scenarios))
for (field in c("receipt_month", "extra_cost")) {
  a <- tapply(scenarios$independent_bp, scenarios[[field]], sum)
  b <- tapply(scenarios$clustered_bp, scenarios[[field]], sum)
  if (!identical(a, b)) stop(paste("Scenario marginals differ:", field))
}

fixed <- scenarios
fixed$receipt_month <- early
paths <- make_paths(flows, scenarios, benefit)
fixed_paths <- make_paths(flows, fixed, benefit)
capital <- sort(unique(c(seq(0, 150000, 5000), initial_cash)))
results <- list(
  risk_tables(fixed_paths, scenarios$independent_bp, capital, "fixed_early"),
  risk_tables(paths, scenarios$independent_bp, capital, "independent"),
  risk_tables(paths, scenarios$clustered_bp, capital, "clustered")
)
combine <- function(table) do.call(rbind, lapply(results, function(x) x[[table]]))
cap <- combine("capital")
by_month <- combine("months")
reserve <- combine("reserve")
case_months <- c(none = 13L, early = early, late = late)
baseline <- do.call(rbind, lapply(names(case_months), function(case) {
  path <- cashflow_path(flows, case_months[[case]], benefit)
  path$case <- case
  path$balance <- initial_cash + path$cumulative_net
  path$peak_reserve <- max(path$reserve_through_month)
  path$gap <- pmax(-path$balance, 0)
  path
}))

dir.create(out, recursive = TRUE, showWarnings = FALSE)
write.csv(baseline, file.path(out, "deterministic_monthly.csv"), row.names = FALSE)
write.csv(cap, file.path(out, "capital_risk.csv"), row.names = FALSE)
write.csv(by_month, file.path(out, "shortfall_timing.csv"), row.names = FALSE)
write.csv(reserve, file.path(out, "reserve_summary.csv"), row.names = FALSE)
scenario_paths <- scenarios
scenario_paths$required_reserve <- paths[12L, ]
scenario_paths$fixed_early_reserve <- fixed_paths[12L, ]
write.csv(scenario_paths, file.path(out, "scenario_paths.csv"), row.names = FALSE)

png(file.path(out, "capital_risk.png"), width = 1200, height = 700, res = 130)
par(mar = c(4.4, 4.7, 3, 1.2))
colors <- c("#168178", "#3565A6", "#B74431")
plot(0, 0, type = "n", xlim = range(capital / 1000), ylim = c(0, 1),
     xlab = "Initial available cash (NT$ thousand)", ylab = "Risk of a shortfall by month 12",
     yaxt = "n", main = "First-year liquidity risk | illustrative assumptions")
axis(2, at = seq(0, 1, 0.2), labels = paste0(seq(0, 100, 20), "%"), las = 1)
abline(h = seq(0, 1, 0.2), col = "#E6EAEE")
result_models <- c("fixed_early", "independent", "clustered")
for (i in seq_along(colors)) {
  which_model <- cap$model == result_models[i]
  jump <- sort(unique(c(0, cap$initial_cash[which_model], fixed_paths[12L, ], paths[12L, ])))
  weights <- if (i == 3L) scenarios$clustered_bp else scenarios$independent_bp
  end_reserve <- if (i == 1L) fixed_paths[12L, ] else paths[12L, ]
  survival <- vapply(jump, function(u) sum(weights[end_reserve > u]) / 10000, numeric(1L))
  lines(jump / 1000, survival, type = "s", col = colors[i], lty = i, lwd = 2.6)
}
legend("topright", c("Payment always in month 2", "Uncertain timing, independent cost",
       "Uncertain timing, cost clustered with delay"), col = colors,
       lty = seq_along(colors), lwd = 2.6, bty = "n", cex = 0.83)
invisible(dev.off())

print(reserve, row.names = FALSE)
cat(sprintf("Results written to %s. Scenario probabilities are illustrative.\n", out))
