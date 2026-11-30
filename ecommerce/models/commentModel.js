const { query } = require("../config/database");
const { toNull } = require("../utils/dbErrors");

// parentCommentId is empty for a top-level comment, or the id of the comment being replied to
const createComment = async (memberId, reviewId, parentCommentId, commentText) => {
  await query("CALL public.create_comment($1, $2, $3, $4)", [
    memberId,
    toNull(reviewId),
    toNull(parentCommentId),
    toNull(commentText),
  ]);
};

const deleteComment = async (memberId, commentId) => {
  await query("CALL public.delete_comment($1, $2)", [memberId, toNull(commentId)]);
};

// All comments of a review in thread order, each with its depth
const getComments = async (reviewId) => {
  const result = await query("SELECT * FROM public.get_comments($1)", [reviewId]);
  return result.rows;
};

module.exports = { createComment, deleteComment, getComments };
