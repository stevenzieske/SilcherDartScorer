"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SubmitThrowSchema = exports.MatchRulesSchema = void 0;
const zod_1 = require("zod");
exports.MatchRulesSchema = zod_1.z.object({
    startingScore: zod_1.z.number().int().positive(),
    legsToWin: zod_1.z.number().int().min(1),
    doubleIn: zod_1.z.boolean(),
    doubleOut: zod_1.z.boolean(),
    setsToWin: zod_1.z.number().int().min(0).default(0),
});
exports.SubmitThrowSchema = exports.MatchRulesSchema.extend({
    judgeId: zod_1.z.string().min(1),
    darts: zod_1.z.array(zod_1.z.string()).min(1).max(3),
    /** Turns recorded in the match when this one was entered (`countTurns`) */
    expectedTurn: zod_1.z.number().int().nonnegative(),
});
