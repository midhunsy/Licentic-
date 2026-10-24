export const checkOwner = (ownerUserId, userId) => {
  if (ownerUserId.toString() !== userId.toString()) {
    const error = new Error("Unauthorized: You do not own this license");
    error.statusCode = 401;
    throw error;
  }
};  