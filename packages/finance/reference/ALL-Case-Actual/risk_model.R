expense_fields <- c("living", "medical", "copay", "transport", "paid_care")

validate_cashflows <- function(flows, horizon = 12L) {
  fields <- c("net_income", expense_fields)
  if (!is.data.frame(flows) || !all(c("month", fields) %in% names(flows)) ||
      nrow(flows) != horizon || !isTRUE(all(flows$month == seq_len(horizon)))) {
    stop("Cash flows must contain consecutive months and all six money columns.")
  }
  for (field in fields) {
    validate_whole(flows[[field]], 0, Inf, field)
  }
  invisible(flows)
}

validate_whole <- function(x, min_value, max_value, label) {
  if (!is.numeric(x) || length(x) == 0L ||
      any(!is.finite(x) | x != trunc(x) | x < min_value | x > max_value)) {
    stop(paste("Invalid or missing whole-number values in", label))
  }
}

cashflow_path <- function(flows, receipt_month, benefit, stress_month = 2L, extra_cost = 0,
                          advance = 0, advance_month = 2L) {
  validate_cashflows(flows)
  if (any(lengths(list(receipt_month, benefit, stress_month, extra_cost, advance, advance_month)) != 1L)) {
    stop("Monthly path inputs must be scalars.")
  }
  validate_whole(receipt_month, 1, 13, "receipt_month")
  validate_whole(stress_month, 1, 12, "stress_month")
  validate_whole(advance_month, 1, 12, "advance_month")
  validate_whole(c(benefit, extra_cost), 0, Inf, "benefit and extra_cost")
  validate_whole(advance, 0, benefit, "advance")

  first_receipt <- min(advance_month, receipt_month)
  payout <- ifelse(flows$month == first_receipt, advance, 0) +
    ifelse(flows$month == receipt_month, benefit - advance, 0)
  shock <- ifelse(flows$month == stress_month, extra_cost, 0)
  cashflow_rollforward(flows, payout, shock)[c("month", "cumulative_net", "reserve_through_month")]
}

cashflow_rollforward <- function(flows, payout, extra_cost = 0) {
  expense <- rowSums(flows[expense_fields]) + extra_cost
  net <- flows$net_income + payout - expense
  cumulative_net <- cumsum(net)
  data.frame(
    month = flows$month,
    expense = expense,
    monthly_net = net,
    cumulative_net = cumulative_net,
    reserve_through_month = cummax(pmax(-cumulative_net, 0))
  )
}

verify_excel <- function(flows, expected, initial_cash, benefit, early_month, late_month) {
  cases <- c(none = 13L, early = early_month, late = late_month)
  for (case in names(cases)) {
    path <- cashflow_path(flows, cases[[case]], benefit)
    if (!isTRUE(all(initial_cash + path$cumulative_net == expected[[case]])) ||
        length(expected[[case]]) != 12L) {
      stop(paste("Excel reconciliation failed:", case))
    }
  }
  invisible(36L)
}

make_paths <- function(flows, scenarios, benefit, advance = 0, advance_month = 2L) {
  if (!is.data.frame(scenarios) ||
      !all(c("receipt_month", "stress_month", "extra_cost") %in% names(scenarios)) ||
      nrow(scenarios) == 0L) {
    stop("At least one scenario is required.")
  }
  vapply(seq_len(nrow(scenarios)), function(i) {
    case <- scenarios[i, ]
    cashflow_path(
      flows, case$receipt_month, benefit, case$stress_month, case$extra_cost, advance, advance_month
    )$reserve_through_month
  }, numeric(12L))
}

validate_weights <- function(basis_points, n_paths) {
  validate_whole(basis_points, 0, 10000, "scenario weights")
  if (length(basis_points) != n_paths || sum(basis_points) != 10000) {
    stop("Each model's scenario weights must sum to 10,000 basis points.")
  }
}

reserve_quantile <- function(reserve, basis_points, probability) {
  order_by_reserve <- order(reserve)
  order_by_reserve <- order_by_reserve[basis_points[order_by_reserve] > 0]
  cdf <- cumsum(basis_points[order_by_reserve])
  reserve[order_by_reserve[which(cdf >= probability * 10000 - 1e-9)[1L]]]
}

reserve_tail_mean <- function(reserve, basis_points, probability) {
  highest_first <- order(reserve, decreasing = TRUE)
  mass <- basis_points[highest_first]
  tail_bp <- round((1 - probability) * 10000)
  before <- cumsum(mass) - mass
  used <- pmin(mass, pmax(tail_bp - before, 0))
  sum(reserve[highest_first] * used) / tail_bp
}

risk_tables <- function(path_reserves, basis_points, capital, model) {
  validate_weights(basis_points, ncol(path_reserves))
  validate_whole(capital, 0, Inf, "initial cash")
  reserve <- path_reserves[nrow(path_reserves), ]
  capital_table <- do.call(rbind, lapply(capital, function(initial_cash) {
    gap <- pmax(reserve - initial_cash, 0)
    short_bp <- sum(basis_points[gap > 0])
    data.frame(
      model = model, initial_cash = initial_cash,
      shortfall_probability = short_bp / 10000,
      expected_peak_gap = sum(gap * basis_points) / 10000,
      mean_peak_gap_when_short = if (short_bp > 0) sum(gap * basis_points) / short_bp else NA_real_
    )
  }))
  months <- do.call(rbind, lapply(capital, function(initial_cash) {
    cumulative_bp <- drop((path_reserves > initial_cash) %*% basis_points)
    data.frame(
      model = model, initial_cash = initial_cash, month = seq_len(nrow(path_reserves)),
      cumulative_shortfall_probability = cumulative_bp / 10000,
      first_shortfall_probability = diff(c(0, cumulative_bp)) / 10000
    )
  }))
  reserve_table <- data.frame(
    model = model, p90_reserve = reserve_quantile(reserve, basis_points, 0.90),
    p95_reserve = reserve_quantile(reserve, basis_points, 0.95),
    es95_reserve = reserve_tail_mean(reserve, basis_points, 0.95),
    maximum_reserve = max(reserve[basis_points > 0])
  )
  list(capital = capital_table, months = months, reserve = reserve_table)
}
