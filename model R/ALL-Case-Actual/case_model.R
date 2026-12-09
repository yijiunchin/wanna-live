case_cashflow <- function(flows, initial_cash) {
  validate_whole(initial_cash, 0, Inf, "initial cash")
  if (length(initial_cash) != 1L) stop("Initial cash must be one amount.")
  required <- c("month", "net_income", expense_fields, "insurance_received", "data_status")
  if (!is.data.frame(flows) || !all(required %in% names(flows)) ||
      !identical(as.numeric(flows$month), as.numeric(seq_len(12L)))) {
    stop("Export the R sheet as CSV UTF-8 with months 1 to 12 and the original headers.")
  }

  data_status <- trimws(flows$data_status)
  complete <- data_status %in% c("實際", "含估計", "示範")
  if (any(!(data_status %in% c("實際", "含估計", "示範", "未核對", "待補")))) {
    stop("Unknown data_status. Use the workbook's R export sheet.")
  }
  horizon <- sum(cumprod(complete))
  if (horizon == 0L) stop("Check month 1 in Excel and export its complete cash flow first.")
  idx <- seq_len(horizon)
  used <- flows[idx, , drop = FALSE]
  validate_cashflows(used, horizon)
  validate_whole(used$insurance_received, 0, Inf, "insurance received")
  path <- cashflow_rollforward(used, used$insurance_received)
  balance <- initial_cash + path$cumulative_net
  gap <- pmax(-balance, 0)
  short <- idx[gap > 0]

  monthly <- data.frame(
    month = seq_len(12L), data_status = data_status,
    calculation_status = ifelse(complete, "waiting_for_earlier_month", "not_verified")
  )
  monthly$calculation_status[idx] <- "calculated"
  for (column in c("net_income", "expense", "insurance_received", "monthly_net",
                   "cumulative_net", "balance", "gap", "reserve_through_month")) {
    monthly[[column]] <- NA_real_
  }
  monthly[idx, c("net_income", "expense", "insurance_received", "monthly_net",
                "cumulative_net", "balance", "gap", "reserve_through_month")] <- list(
    used$net_income, path$expense, used$insurance_received, path$monthly_net,
    path$cumulative_net, balance, gap, path$reserve_through_month
  )

  summary <- data.frame(
    calculated_months = horizon, full_year_available = horizon == 12L,
    contains_demo = any(data_status[idx] == "示範"),
    contains_estimates = any(data_status[idx] == "含估計"),
    initial_cash = initial_cash, insurance_received = sum(used$insurance_received),
    last_month_balance = balance[horizon], peak_gap = max(gap),
    first_shortfall_month = if (length(short)) short[1L] else NA_integer_,
    required_initial_cash = path$reserve_through_month[horizon]
  )
  list(monthly = monthly, summary = summary)
}
