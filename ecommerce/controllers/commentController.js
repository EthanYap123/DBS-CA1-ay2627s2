const commentModel = require("../models/commentModel");
const { sendDbError } = require("../utils/dbErrors");

const NUMBER_MESSAGE = "The review and comment ids must be whole numbers.";

// The member id always comes from the login token (req.user), never from the request body,
// so a member can only comment or delete as themselves.

const createComment = async (req, res) => {
  try {
    const { reviewId, parentCommentId, commentText } = req.body;
    await commentModel.createComment(req.user.id, reviewId, parentCommentId, commentText);
    res.status(201).json({ success: true, message: "Comment posted." });
  } catch (err) {
    sendDbError(res, err, NUMBER_MESSAGE);
  }
};

const deleteComment = async (req, res) => {
  try {
    const { commentId } = req.body;
    await commentModel.deleteComment(req.user.id, commentId);
    res.json({ success: true, message: "Comment deleted." });
  } catch (err) {
    sendDbError(res, err, NUMBER_MESSAGE);
  }
};

module.exports = { createComment, deleteComment };
