"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AdvanceKnockoutSchema = exports.StartMatchSchema = exports.CreateQuickMatchSchema = void 0;
const zod_1 = require("zod");
const submit_throw_dto_1 = require("./submit-throw.dto");
exports.CreateQuickMatchSchema = submit_throw_dto_1.MatchRulesSchema.extend({
    players: zod_1.z.array(zod_1.z.string().min(1)).min(2).refine(p => new Set(p).size === p.length, 'A player can only play once'),
});
exports.StartMatchSchema = zod_1.z.object({
    startingPlayerIndex: zod_1.z.union([zod_1.z.literal(0), zod_1.z.literal(1)]).default(0),
});
exports.AdvanceKnockoutSchema = zod_1.z.object({
    knockoutLegsToWin: zod_1.z.number().int().min(1).optional(),
});
