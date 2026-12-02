const sendSuccess = (res, options = {}) => {
  const {
    statusCode = 200,
    data = null,
    message = '',
    meta = {}
  } = options;

  return res.status(statusCode).json({
    success: true,
    data,
    message,
    meta
  });
};

const buildPaginationMeta = ({
  page,
  limit,
  total,
  requestId
}) => {
  const totalPages = total === 0 ? 0 : Math.ceil(total / limit);

  return {
    page,
    limit,
    total,
    totalPages,
    hasNextPage: page < totalPages,
    hasPrevPage: page > 1,
    requestId
  };
};

module.exports = {
  sendSuccess,
  buildPaginationMeta
};
