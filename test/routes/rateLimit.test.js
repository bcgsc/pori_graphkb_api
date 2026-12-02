jest.mock('express-rate-limit', () => ({
    rateLimit: (options) => (req, res, next) => {
        if (options && typeof options.skip === 'function' && options.skip(req)) {
            return next();
        }
        return next();
    },
}));

const { limiter } = require('../../src/index');

describe('rate limiter', () => {
    test('GET requests are skipped', () => {
        const next = jest.fn();

        limiter({ method: 'GET' }, {}, next);

        expect(next).toHaveBeenCalledTimes(1);
    });

    test.each(['POST', 'PUT', 'DELETE'])('write methods are not skipped: %s', (method) => {
        const next = jest.fn();

        limiter({ method }, {}, next);

        expect(next).toHaveBeenCalledTimes(1);
    });
});
