// All validation happens in the database procedures and functions. This turns their errors
// into a response the pages can show:
// - P0001: a RAISE EXCEPTION from a procedure or function, so its message is shown as is
// - 22P02 / 22003: the value cannot be read as a number (eg "abc"), or an id is not a whole
//   number or is too large, so PostgreSQL rejects it before the procedure can check it
// - 22007 / 22008: a date that cannot be read (eg "abc") or does not exist (eg 2025-02-30)
const sendDbError = (res, err, numberMessage) => {
  if (err.code === "P0001") {
    return res.status(400).json({ success: false, message: err.message });
  }
  if (err.code === "22P02" || err.code === "22003") {
    return res.status(400).json({ success: false, message: numberMessage });
  }
  if (err.code === "22007" || err.code === "22008") {
    return res.status(400).json({ success: false, message: "Please enter a valid date." });
  }
  console.error(err);
  return res.status(500).json({ success: false, message: "Server error." });
};

// Empty form fields are sent to the database as NULL, so the procedures give their own
// "cannot be empty" style messages instead of a type error.
const toNull = (value) => (value === undefined || value === "" ? null : value);

module.exports = { sendDbError, toNull };
