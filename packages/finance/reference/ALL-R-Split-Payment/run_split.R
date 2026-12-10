source("risk_model.R", encoding = "UTF-8")

flows <- read.csv("inputs/monthly_demo.csv", fileEncoding = "UTF-8-BOM")
settings <- read.csv("inputs/baseline_settings.csv")
scenarios <- read.csv("inputs/demo_weights.csv")
benefit <- settings$benefit[1L]
advance <- 30000
advance_month <- 2L
capital <- sort(unique(c(seq(0, 150000, 5000), settings$initial_cash[1L])))

single <- make_paths(flows, scenarios, benefit)
split <- make_paths(flows, scenarios, benefit, advance, advance_month)
weights_by_model <- list(independent = scenarios$independent_bp,
                         clustered = scenarios$clustered_bp)
comparison <- lapply(names(weights_by_model), function(model) {
  weights <- weights_by_model[[model]]
  full <- risk_tables(single, weights, capital, model)
  staged <- risk_tables(split, weights, capital, model)
  summary <- rbind(
    cbind(policy = "single", full$reserve),
    cbind(policy = "split", staged$reserve)
  )
  risks <- data.frame(
    model = model, initial_cash = capital,
    single_probability = full$capital$shortfall_probability,
    split_probability = staged$capital$shortfall_probability,
    probability_reduction_pp = 100 * (
      full$capital$shortfall_probability - staged$capital$shortfall_probability
    )
  )
  list(summary = summary, risks = risks)
})

summary <- do.call(rbind, lapply(comparison, function(row) row$summary))
risks <- do.call(rbind, lapply(comparison, function(row) row$risks))
scenarios$single_reserve <- single[12L, ]
scenarios$split_reserve <- split[12L, ]
scenarios$reserve_reduction <- scenarios$single_reserve - scenarios$split_reserve
scenarios$single_received_in_year <- ifelse(scenarios$receipt_month <= 12L, benefit, 0)
scenarios$split_received_in_year <- ifelse(scenarios$receipt_month <= 12L, benefit, advance)

out <- "results"
dir.create(out, recursive = TRUE, showWarnings = FALSE)
write.csv(summary, file.path(out, "split_summary.csv"), row.names = FALSE)
write.csv(risks, file.path(out, "split_capital_risk.csv"), row.names = FALSE)
write.csv(scenarios, file.path(out, "split_scenario_paths.csv"), row.names = FALSE)
print(summary, row.names = FALSE)
cat("Compared the same 12 illustrative scenarios under both payment schedules.\n")
