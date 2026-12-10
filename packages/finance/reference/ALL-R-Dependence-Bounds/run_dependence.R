source("risk_model.R", encoding = "UTF-8")

maximum_event_bp <- function(event, row_bp, col_bp) {
  row_subsets <- expand.grid(rep(list(c(FALSE, TRUE)), length(row_bp)))
  # A cut pays for rows left outside and all event-neighbor columns of rows inside.
  capacity <- apply(row_subsets, 1L, function(selected) {
    event_neighbors <- colSums(event[selected, , drop = FALSE]) > 0
    sum(row_bp[!selected]) + sum(col_bp[event_neighbors])
  })
  min(capacity)
}

event_bounds <- function(event, row_bp, col_bp) {
  stopifnot(sum(row_bp) == sum(col_bp), nrow(event) == length(row_bp),
            ncol(event) == length(col_bp))
  c(lower = sum(row_bp) - maximum_event_bp(!event, row_bp, col_bp),
    upper = maximum_event_bp(event, row_bp, col_bp))
}

stopifnot(identical(unname(event_bounds(diag(2) == 1, c(6000, 4000), c(5000, 5000))),
                    c(1000, 9000)))

flows <- read.csv("inputs/monthly_demo.csv", fileEncoding = "UTF-8-BOM")
scenarios <- read.csv("inputs/demo_weights.csv")
benefit <- read.csv("inputs/baseline_settings.csv")$benefit[1L]
advance <- 30000
validate_weights(scenarios$independent_bp, nrow(scenarios))
validate_weights(scenarios$clustered_bp, nrow(scenarios))

receipt_months <- sort(unique(scenarios$receipt_month))
costs <- sort(unique(scenarios$extra_cost))
cell_index <- cbind(match(scenarios$receipt_month, receipt_months),
                    match(scenarios$extra_cost, costs))
stopifnot(nrow(cell_index) == length(receipt_months) * length(costs),
          anyDuplicated(cell_index, MARGIN = 1L) == 0L)

to_matrix <- function(values) {
  cells <- matrix(NA, nrow = length(receipt_months), ncol = length(costs))
  cells[cell_index] <- values
  cells
}
independent <- to_matrix(scenarios$independent_bp)
clustered <- to_matrix(scenarios$clustered_bp)
row_bp <- rowSums(independent)
col_bp <- colSums(independent)
stopifnot(all(row_bp == rowSums(clustered)), all(col_bp == colSums(clustered)))

single <- make_paths(flows, scenarios, benefit)[12L, ]
split <- make_paths(flows, scenarios, benefit, advance, 2L)[12L, ]
stopifnot(all(split <= single))
cash_points <- sort(unique(c(0, single, split, 50000, 75000, 100000)))

describe_event <- function(values, cash, label) {
  event <- to_matrix(values)
  range <- event_bounds(event, row_bp, col_bp)
  samples <- c(sum(independent[event]), sum(clustered[event]))
  stopifnot(all(samples >= range["lower"]), all(samples <= range["upper"]))
  data.frame(
    initial_cash = cash, event = label,
    minimum_probability = unname(range["lower"]) / 10000,
    maximum_probability = unname(range["upper"]) / 10000,
    independent_probability = samples[1L] / 10000,
    clustered_probability = samples[2L] / 10000
  )
}

bounds <- do.call(rbind, lapply(cash_points, function(cash) {
  rbind(
    describe_event(single > cash, cash, "single_shortfall"),
    describe_event(split > cash, cash, "split_shortfall"),
    describe_event(single > cash & split <= cash, cash, "shortfall_prevented")
  )
}))
reserves <- do.call(rbind, lapply(c("single_shortfall", "split_shortfall"), function(label) {
  a <- bounds[bounds$event == label, ]
  stopifnot(all(diff(a$minimum_probability) <= 0), all(diff(a$maximum_probability) <= 0))
  data.frame(
    event = label,
    minimum_p95_reserve = min(a$initial_cash[a$minimum_probability <= 0.05]),
    maximum_p95_reserve = min(a$initial_cash[a$maximum_probability <= 0.05]),
    independent_p95_reserve = min(a$initial_cash[a$independent_probability <= 0.05]),
    clustered_p95_reserve = min(a$initial_cash[a$clustered_probability <= 0.05])
  )
}))

dir.create("results", recursive = TRUE, showWarnings = FALSE)
write.csv(bounds, "results/dependence_bounds.csv", row.names = FALSE)
write.csv(reserves, "results/dependence_p95.csv", row.names = FALSE)
print(subset(bounds, initial_cash == 50000), row.names = FALSE)
print(reserves, row.names = FALSE)
