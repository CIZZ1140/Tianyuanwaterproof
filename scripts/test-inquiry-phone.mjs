import assert from 'node:assert/strict';
import { inquiryPhone } from '../src/lib/inquiry-phone.mjs';

for (const [code, input, expected] of [
  ['+1', ' 202 555 0114 ', '+12025550114'],
  ['+1', '+1 (202) 555-0114', '+12025550114'],
  ['+1', '＋１ ２０２５５５０１１４', '+12025550114'],
  ['+1', '\u200f+١ ٢٠٢ ٥٥٥ ٠١١٤', '+12025550114'],
  ['+1', '۲۰۲ ۵۵۵ ۰۱۱۴', '+12025550114'],
  ['+1242', '+1 242 555 0100', '+12425550100'],
  ['+39', '02 0000 0000', '+390200000000'],
]) assert.deepEqual(inquiryPhone(code, input), { error: '', full: expected });
for (const [code, input, error] of [
  ['', '+1 202 555 0114', 'code'],
  ['+44', '+1 202 555 0114', 'mismatch'],
  ['+1', '+1', 'number'],
  ['+1', '   ', 'number'],
  ['+1', '---', 'number'],
  ['+1', '202+5550114', 'number'],
]) assert.deepEqual(inquiryPhone(code, input), { error, full: '' });
console.log('PASS dialing code selection and 13 formatting and correction cases.');
