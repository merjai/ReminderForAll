(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory()
  } else {
    root.Constants = factory()
  }
})(typeof self !== 'undefined' ? self : this, function () {
  const COLORS = ['#ff6b6b', '#ffa502', '#ffd93d', '#2ed573', '#1e90ff', '#a55eea', '#ff7feb', '#778ca3']
  return { COLORS }
})
