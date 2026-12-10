source("risk_model.R", encoding = "UTF-8")

flows <- read.csv("inputs/monthly_demo.csv", fileEncoding = "UTF-8-BOM")
scenarios <- read.csv("inputs/demo_weights.csv")
benefit <- read.csv("inputs/baseline_settings.csv")$benefit[1L]
validate_whole(benefit, 0, Inf, "benefit")

weights <- list(independent = scenarios$independent_bp, clustered = scenarios$clustered_bp)
for (model_weights in weights) validate_weights(model_weights, nrow(scenarios))
months <- 1:3
amounts <- sort(unique(c(seq(0, benefit, by = 10000), benefit)))
cash_levels <- c(50000, 75000, 100000)
target_bp <- 500

shortfall_bp <- function(reserve, cash, weight) sum(weight[reserve > cash])

settings <- expand.grid(advance_month = months, advance_amount = amounts)
grid <- do.call(rbind, lapply(seq_len(nrow(settings)), function(i) {
  month <- settings$advance_month[i]
  amount <- settings$advance_amount[i]
  reserve <- make_paths(flows, scenarios, benefit, amount, month)[12L, ]
  do.call(rbind, lapply(names(weights), function(model) {
    w <- weights[[model]]
    data.frame(
      model = model, advance_month = month, advance_amount = amount,
      p95_reserve = reserve_quantile(reserve, w, 0.95),
      es95_reserve = reserve_tail_mean(reserve, w, 0.95),
      risk_at_50000 = shortfall_bp(reserve, 50000, w) / 10000,
      risk_at_75000 = shortfall_bp(reserve, 75000, w) / 10000,
      risk_at_100000 = shortfall_bp(reserve, 100000, w) / 10000
    )
  }))
}))

single <- vapply(seq_len(nrow(scenarios)), function(i) {
  s <- scenarios[i, ]
  cashflow_path(flows, s$receipt_month, benefit, s$stress_month, s$extra_cost)$cumulative_net
}, numeric(12L))

minimum_for_path <- function(cash, month, i) {
  # An advance adds cash only between its arrival and the original payment.
  window <- flows$month >= month & flows$month < scenarios$receipt_month[i]
  shortage <- -cash - single[, i]
  if (any((!window) & shortage > 0)) return(Inf)
  needed <- max(c(0, shortage[window]))
  if (needed > benefit) return(Inf)
  needed
}

targets <- expand.grid(advance_month = months, initial_cash = cash_levels)
thresholds <- do.call(rbind, lapply(seq_len(nrow(targets)), function(i) {
  month <- targets$advance_month[i]
  cash <- targets$initial_cash[i]
  needed <- vapply(seq_len(nrow(scenarios)), function(s) minimum_for_path(cash, month, s), numeric(1L))
  full_reserves <- make_paths(flows, scenarios, benefit, benefit, month)[12L, ]
  do.call(rbind, lapply(names(weights), function(model) {
    w <- weights[[model]]
    minimum <- reserve_quantile(needed, w, 1 - target_bp / 10000)
    full_risk <- shortfall_bp(full_reserves, cash, w)
    result_bp <- NA_real_
    if (is.finite(minimum)) {
      reserve <- make_paths(flows, scenarios, benefit, minimum, month)[12L, ]
      result_bp <- shortfall_bp(reserve, cash, w)
      stopifnot(result_bp <= target_bp)
      if (minimum > 0) {
        previous <- make_paths(flows, scenarios, benefit, minimum - 1, month)[12L, ]
        stopifnot(shortfall_bp(previous, cash, w) > target_bp)
      }
    } else {
      stopifnot(full_risk > target_bp)
    }
    data.frame(
      model = model, initial_cash = cash, advance_month = month,
      target_shortfall_probability = target_bp / 10000,
      feasible = is.finite(minimum),
      minimum_advance = if (is.finite(minimum)) minimum else NA_real_,
      risk_at_minimum = result_bp / 10000,
      risk_at_full_advance = full_risk / 10000
    )
  }))
}))

dir.create("results", recursive = TRUE, showWarnings = FALSE)
write.csv(grid, "results/advance_sensitivity.csv", row.names = FALSE)
write.csv(thresholds, "results/minimum_advance.csv", row.names = FALSE, na = "")
cat(sprintf("Verified %d design and model combinations and %d advance targets.\n",
            nrow(grid), nrow(thresholds)))
