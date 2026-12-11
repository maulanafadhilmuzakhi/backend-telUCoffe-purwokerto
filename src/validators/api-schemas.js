import Joi from 'joi';

export const restockBodySchema = Joi.object({
  amount: Joi.number().positive().max(99_999_999_999.999).precision(3).required(),
}).unknown(false);

export const transactionBodySchema = Joi.object({
  items: Joi.object()
    .pattern(/^M\d+$/, Joi.number().integer().positive().max(2_147_483_647))
    .min(1)
    .required()
    .unknown(false),
  paymentMethod: Joi.string().trim().min(1).max(30).required(),
  notes: Joi.string().trim().max(500).allow('').optional(),
}).unknown(false);

export const orderStatusBodySchema = Joi.object({
  status: Joi.string().valid('Menunggu', 'Sedang Diracik', 'Selesai').required(),
}).unknown(false);

export const registerBodySchema = Joi.object({
  fullName: Joi.string().trim().min(2).max(100).required(),
  email: Joi.string().trim().lowercase().email().max(254).required(),
  password: Joi.string().min(8).max(72).required(),
  inviteCode: Joi.string().trim().min(1).max(200).required(),
}).unknown(false);

export const loginBodySchema = Joi.object({
  email: Joi.string().trim().lowercase().email().max(254).required(),
  password: Joi.string().min(1).max(72).required(),
}).unknown(false);
