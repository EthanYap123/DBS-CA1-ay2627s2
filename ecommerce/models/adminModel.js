const { query } = require("../config/database");
const { toNull } = require("../utils/dbErrors");

// All filtering, grouping and sorting is done by get_sale_order_summary.
// Empty values are sent as NULL, which the function treats as "no filter".
const getSaleOrderSummary = async (filters) => {
  const result = await query(
    "SELECT * FROM public.get_sale_order_summary($1, $2, $3, $4, $5, $6, $7, $8)",
    [
      toNull(filters.startDate),
      toNull(filters.endDate),
      toNull(filters.gender),
      toNull(filters.productType),
      toNull(filters.ageGroup),
      toNull(filters.status),
      toNull(filters.groupBy),
      toNull(filters.sortBy),
    ]
  );
  return result.rows;
};

module.exports = { getSaleOrderSummary };
