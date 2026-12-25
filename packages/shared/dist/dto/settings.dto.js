"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SettingsSchema = void 0;
const zod_1 = require("zod");
exports.SettingsSchema = zod_1.z.object({ judgePinRequired: zod_1.z.boolean() });
