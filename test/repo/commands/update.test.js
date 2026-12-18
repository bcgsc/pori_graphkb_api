const { modifyEdgeTx, updateNodeTx } = require('../../../src/repo/commands/update');
const {
    PermissionError,
} = require('../../../src/repo/error');
const { generateDefaultGroups } = require('../../../src/repo/schema');

const groups = generateDefaultGroups();

describe('remove (delete edge)', () => {
    const db = {
        record: {
            get: jest.fn().mockResolvedValue([
                { '@class': 'Vocabulary' },
                { '@class': 'Vocabulary' },
            ]),
        },
    };

    afterEach(() => {
        jest.clearAllMocks();
    });

    test('throws permission error when user cannot delete node types', async () => {
        await expect(modifyEdgeTx(db, {
            changes: null,
            modelName: 'SubClassOf',
            original: { '@class': 'SubClassOf', in: '#4:3', out: '#3:4' },
            user: { '@rid': '#45:1', groups: groups.filter((g) => g.name === 'regular') },
        })).rejects.toBeInstanceOf(PermissionError);
    });
});

describe('updateNodeTx (PositionalVariant)', () => {
    afterEach(() => {
        jest.clearAllMocks();
    });

    test('sets break2Repr to null when break2Start and break2End are updated to null', async () => {
        const updateSetCalls = [];
        const tx = {
            create: jest.fn().mockReturnValue({
                set: jest.fn().mockReturnThis(),
            }),
            select: jest.fn().mockReturnValue({
                from: jest.fn().mockReturnValue({
                    where: jest.fn().mockReturnThis(),
                }),
            }),
            update: jest.fn().mockReturnValue({
                return: jest.fn().mockReturnThis(),
                set: jest.fn((arg) => {
                    updateSetCalls.push(arg);
                    return tx.update.mock.results[tx.update.mock.results.length - 1].value;
                }),
                where: jest.fn().mockReturnThis(),
            }),
        };

        const commitChain = {
            commit: jest.fn().mockResolvedValue(),
            let: jest.fn((name, fn) => {
                fn(tx);
                return commitChain;
            }),
        };

        const db = {
            let: commitChain.let,
            query: jest.fn().mockReturnValue({
                all: jest.fn().mockResolvedValue([
                    { displayName: 'deletion', shortName: 'del' },
                    { displayName: 'KRAS' },
                ]),
            }),
        };

        const original = {
            '@class': 'PositionalVariant',
            '@rid': '#10:1',
            break1Repr: 'p.G12',
            break1Start: {
                '@class': 'ProteinPosition',
                pos: 12,
                refAA: 'G',
            },
            break2End: {
                '@class': 'ProteinPosition',
                pos: 20,
                refAA: 'V',
            },
            break2Repr: 'p.A15_V20',
            break2Start: {
                '@class': 'ProteinPosition',
                pos: 15,
                refAA: 'A',
            },
            createdAt: 1000,
            createdBy: '#45:1',
            reference1: '#1:1',
            type: '#2:1',
            updatedAt: 1000,
            updatedBy: '#45:1',
            uuid: '12345678-1234-4123-8123-123456789012',
        };

        const changes = {
            break2End: null,
            break2Start: null,
        };

        await updateNodeTx(db, {
            changes,
            modelName: 'PositionalVariant',
            original,
            user: { '@rid': '#45:1', groups: groups.filter((g) => g.name === 'admin') },
        });

        expect(updateSetCalls[0]).toMatchObject({
            break1Repr: 'p.G12',
            break2End: null,
            break2Repr: null,
            break2Start: null,
        });
        expect(commitChain.commit).toHaveBeenCalledTimes(1);
    });
});
