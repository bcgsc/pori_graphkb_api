const HTTP_STATUS = require('http-status-codes');
const jc = require('json-cycle');

const { ValidationError, schema: schemaDefn } = require('@bcgsc-pori/graphkb-schema');
const { parseVariant, ParsingError } = require('@bcgsc-pori/graphkb-parser');

const openapi = require('./openapi');
const resource = require('./resource');
const { logger } = require('../repo/logging');
const {
    castBoolean,
    checkStandardOptions,
} = require('../repo/query_builder/util');
const { fetchDisplayName, selectCounts } = require('../repo/commands');
const { addErrorRoute } = require('./error');
const { addQueryRoute } = require('./query');
const { checkClassPermissions } = require('../middleware/auth');

const parseClassListQueryParam = (param) => param.split(',').map((cls) => schemaDefn.get(cls).name);

const addStatsRoute = (app) => {
    // add the stats route
    const defaultClassList = Object.keys(schemaDefn.models).filter(
        (name) => !schemaDefn.models[name].isAbstract
            && schemaDefn.children(name).length === 0 // terminal classes only
            && !schemaDefn.models[name].embedded,
    );
    app.router.get('/stats', async (req, res, next) => {
        let session;

        try {
            session = await app.pool.acquire();
        } catch (err) {
            return next(err);
        }

        try {
            const { groupBy = '', history = false } = checkStandardOptions(req.query);

            const classList = req.query.classList
                ? parseClassListQueryParam(req.query.classList)
                : defaultClassList;
            const stats = await selectCounts(session, { classList, groupBy, history });
            session.close();
            return res.status(HTTP_STATUS.OK).json(jc.decycle({ result: stats }));
        } catch (err) {
            session.close();
            return next(err);
        }
    });
};

const addParserRoute = (app) => {
    logger.info('NEW ROUTE [POST] /parse');
    app.router.post('/parse', async (req, res, next) => {
        if (!req.body || !req.body.content) {
            return next(new ValidationError('body.content is a required input'));
        }
        const { content, requireFeatures = true, ...rest } = req.body;

        if (Object.keys(rest).length) {
            return next(new ValidationError(`Unexpected attributes: ${Object.keys(rest).join(', ')}`));
        }

        try {
            const parsed = parseVariant(content, requireFeatures);
            return res.status(HTTP_STATUS.OK).json({ result: parsed });
        } catch (err) {
            if (err instanceof ParsingError) {
                return res.status(HTTP_STATUS.BAD_REQUEST).json(jc.decycle(err));
            }
            return next(err);
        }
    });
};

const addDisplayNameRoute = (app) => {
    logger.info('NEW ROUTE [POST] /displayname');
    app.router.post('/displayname', (req, res, next) => {
        if (!req.body || typeof req.body !== 'object') {
            return next(new ValidationError('request body must be a model object'));
        }
        if (!req.body['@class']) {
            return next(new ValidationError('body.@class is a required input'));
        }

        try {
            req.model = schemaDefn.get(req.body['@class']); // eslint-disable-line no-param-reassign
        } catch (err) {
            return next(err);
        }
        return checkClassPermissions(req, res, next, 'GET');
    }, async (req, res, next) => {
        const { '@class': modelName, ...content } = { ...req.body };
        const formatOptions = { ignoreMissing: true };

        for (const name of ['addDefaults', 'dropExtra', 'ignoreExtra', 'ignoreMissing']) {
            const value = req.query[name];

            if (value !== undefined) {
                try {
                    formatOptions[name] = castBoolean(value);
                } catch (err) {
                    return next(err);
                }
            }
        }

        let session;

        try {
            session = await app.pool.acquire();
        } catch (err) {
            return next(err);
        }

        try {
            const formattedContent = schemaDefn.formatRecord(
                modelName,
                content,
                formatOptions,
            );
            logger.debug(JSON.stringify(formattedContent));
            const result = await fetchDisplayName(
                session,
                modelName,
                formattedContent,
                req.user,
            );
            session.close();

            if (!result) {
                return res.status(HTTP_STATUS.BAD_REQUEST).json({ message: 'Insufficient record content to generate a display name.' });
            }
            return res.status(HTTP_STATUS.OK).json(jc.decycle({ result }));
        } catch (err) {
            session.close();
            return next(err);
        }
    });
};

module.exports = {
    addDisplayNameRoute,
    addErrorRoute,
    addParserRoute,
    addQueryRoute,
    addStatsRoute,
    openapi,
    resource,
};
