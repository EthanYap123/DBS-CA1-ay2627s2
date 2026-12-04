const reviewModel = require("../models/reviewModel");
const { sendDbError } = require("../utils/dbErrors");

const sendError = (res, err) => sendDbError(res, err, "The id and rating must be whole numbers.");

// The member id always comes from the login token (req.user), never from the request body,
// so a member can only act as themselves.

const createReview = async (req, res) => {
  try {
    const { productId, rating, reviewText } = req.body;
    await reviewModel.createReview(req.user.id, productId, rating, reviewText);
    res.status(201).json({ success: true, message: "Review created." });
  } catch (err) {
    sendError(res, err);
  }
};

const getReviews = async (req, res) => {
  try {
    const reviews = await reviewModel.getReviews(req.user.id);
    res.json({ success: true, reviews });
  } catch (err) {
    sendError(res, err);
  }
};

const updateReview = async (req, res) => {
  try {
    const { reviewId, rating, reviewText } = req.body;
    await reviewModel.updateReview(req.user.id, reviewId, rating, reviewText);
    res.json({ success: true, message: "Review updated." });
  } catch (err) {
    sendError(res, err);
  }
};

const deleteReview = async (req, res) => {
  try {
    const { reviewId } = req.body;
    await reviewModel.deleteReview(req.user.id, reviewId);
    res.json({ success: true, message: "Review deleted." });
  } catch (err) {
    // The delete page has no rating, so its message only mentions the id
    sendDbError(res, err, "The review id must be a whole number.");
  }
};

module.exports = { createReview, getReviews, updateReview, deleteReview };
