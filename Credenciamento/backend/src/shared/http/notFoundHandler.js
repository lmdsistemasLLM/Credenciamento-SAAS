const notFoundHandler = (req, res) => {
  return res.status(404).json({
    success: false,
    message: 'Endpoint nao encontrado.',
    errors: [],
    code: 'ROUTE_NOT_FOUND',
    meta: {
      requestId: req.context?.requestId || null
    }
  });
};

module.exports = notFoundHandler;
