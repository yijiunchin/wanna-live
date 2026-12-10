source("risk_model.R", encoding = "UTF-8")
flows <- read.csv("inputs/monthly_demo.csv", fileEncoding = "UTF-8-BOM")
expected <- read.csv("inputs/excel_benchmark.csv")
scenarios <- read.csv("inputs/demo_weights.csv")

stopifnot(verify_excel(flows, expected, 10000, 60000, 2, 3) == 36)
early <- cashflow_path(flows, 2, 60000)
late <- cashflow_path(flows, 3, 60000)
outside <- cashflow_path(flows, 13, 60000)
stopifnot(early$cumulative_net[12] == late$cumulative_net[12],
          early$reserve_through_month[12] == 30000,
          late$reserve_through_month[12] == 50000,
          outside$reserve_through_month[12] == 81000)
stopifnot(identical(outside, cashflow_path(flows, 1, 0)))
paths <- make_paths(flows, scenarios, 60000)
r <- risk_tables(paths, scenarios$independent_bp, c(0, 10000, 50000, 150000), "test")
stopifnot(all(diff(r$capital$shortfall_probability) <= 0),
          r$capital$shortfall_probability[1] == 1,
          r$capital$shortfall_probability[4] == 0,
          sum(r$months$first_shortfall_probability[r$months$initial_cash == 50000]) ==
            r$capital$shortfall_probability[3])
tie <- risk_tables(matrix(c(rep(20, 12), rep(30, 12)), nrow = 12),
                   c(9600, 400), 20, "tie")
stopifnot(tie$capital$shortfall_probability == 0.04,
          tie$reserve$p95_reserve == 20, tie$reserve$es95_reserve == 28)
independent <- risk_tables(paths, scenarios$independent_bp, 100000, "independent")
clustered <- risk_tables(paths, scenarios$clustered_bp, 100000, "clustered")
stopifnot(independent$capital$shortfall_probability == 0.019,
          clustered$capital$shortfall_probability == 0.049,
          independent$reserve$es95_reserve == 94400,
          clustered$reserve$es95_reserve == 116600)
missing <- flows
missing$net_income[2] <- NA
stopifnot(inherits(try(cashflow_path(missing, 2, 60000), silent = TRUE), "try-error"))
stopifnot(inherits(try(risk_tables(paths, rep(500, 12), 50000, "bad"), silent = TRUE), "try-error"))

hand_checked <- read.csv("inputs/split_excel_benchmark.csv")
single <- cashflow_path(flows, 4, 60000, 2, 25000)
split <- cashflow_path(flows, 4, 60000, 2, 25000, advance = 30000)
stopifnot(all(single$cumulative_net == hand_checked$single),
          all(split$cumulative_net == hand_checked$split),
          single$reserve_through_month[12] == 85000,
          split$reserve_through_month[12] == 55000)
stopifnot(identical(early, cashflow_path(flows, 2, 60000, advance = 30000)))
out_of_year <- cashflow_path(flows, 13, 60000, advance = 30000)
stopifnot(all(out_of_year$cumulative_net - outside$cumulative_net ==
                ifelse(flows$month >= 2, 30000, 0)))
split_paths <- make_paths(flows, scenarios, 60000, advance = 30000)
stopifnot(all(split_paths <= paths),
          inherits(try(cashflow_path(flows, 4, 60000, advance = 61000), silent = TRUE), "try-error"))
cat("All R verification checks passed.\n")
