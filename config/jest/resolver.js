const defaultResolver = require('jest-resolve/build/defaultResolver').default
    || require('jest-resolve/build/defaultResolver');

module.exports = (request, options) => {
    if (request.startsWith('node:')) {
        return defaultResolver(request.replace(/^node:/, ''), options);
    }

    return defaultResolver(request, options);
};
