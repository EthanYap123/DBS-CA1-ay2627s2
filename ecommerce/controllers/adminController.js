const adminModel = require("../models/adminModel");
const { sendDbError } = require("../utils/dbErrors");

// GET /api/admin/dashboard/salesOrderSummary?startDate=&endDate=&gender=&productType=&ageGroup=&status=&groupBy=&sortBy=
// The query values are passed to the database function as they are. It checks them and
// does all the summarising, so nothing is worked out here.
const getSaleOrderSummary = async (req, res) => {
  try {
    const { startDate, endDate, gender, productType, ageGroup, status, groupBy, sortBy } = req.query;
    const data = await adminModel.getSaleOrderSummary({
      startDate, endDate, gender, productType, ageGroup, status, groupBy, sortBy,
    });
    res.json({ success: true, data });
  } catch (err) {
    sendDbError(res, err, "Please check the filter values.");
  }
};

module.exports = { getSaleOrderSummary };
