import { z } from "zod";
import { MAX_PARTICIPANTS } from "@/lib/contract-defaults";

export const CustomerSchema = z.object({
  cpf: z
    .string()
    .length(11, "CPF deve ter 11 dígitos")
    .regex(/^\d+$/, "CPF deve conter apenas números")
    .optional()
    .or(z.literal("")),
  name: z.string().min(1, "Nome é obrigatório"),
  email: z.string().email("Email inválido").optional().or(z.literal("")),
  phone: z.string().optional(),
  rg: z.string().optional(),
  address: z.string().optional(),
  addressNumber: z.string().optional(),
  complement: z.string().optional(),
  neighborhood: z.string().optional(),
  zipCode: z
    .string()
    .regex(/^\d{8}$/, "CEP deve ter 8 dígitos")
    .optional()
    .or(z.literal("")),
  city: z.string().optional(),
  state: z
    .string()
    .length(2, "Estado deve ter 2 letras (UF)")
    .optional()
    .or(z.literal("")),
});

export const ContractPaymentStatusSchema = z.enum(["unpaid", "partial", "paid"]);
export const ContractVariableTypeSchema = z.enum(["text", "time", "number", "date"]);

export const ContractTemplateSchema = z.object({
  name: z.string().min(1, "Nome é obrigatório"),
  body: z.string().min(1, "Conteúdo é obrigatório"),
  isDefault: z.boolean().optional(),
  variableTypes: z.record(z.string(), ContractVariableTypeSchema).optional(),
  variableLabels: z.record(z.string(), z.string().trim().max(80)).optional(),
});

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export const PartySchema = z.object({
  customerId: z.number().int().positive(),
  contractTemplateId: z.number().int().positive().optional().nullable(),
  date: z.string().datetime(),
  dateEnd: z.string().datetime().optional().nullable(),
  status: z.enum(["pending", "confirmed", "completed", "cancelled"]).default("pending"),
  childrenCount: z.number().int().min(1, "A quantidade de crianças deve ser no mínimo 1").optional().nullable(),
  adultsCount: z.number().int().min(0, "Quantidade de adultos inválida").optional().nullable(),
  decorationBy: z
    .string()
    .trim()
    .max(120, "Máximo de 120 caracteres")
    .optional()
    .nullable()
    .transform((value) => value || null),
  decorationSetupTime: z.string().regex(TIME_PATTERN, "Horário inválido").optional().nullable(),
  decorationRemovalTime: z.string().regex(TIME_PATTERN, "Horário inválido").optional().nullable(),
});

export const UpdatePartySchema = PartySchema.omit({ status: true });

export function getParticipantsError(childrenCount?: number | null, adultsCount?: number | null): string | null {
  if ((childrenCount ?? 0) + (adultsCount ?? 0) > MAX_PARTICIPANTS) {
    return `A soma de adultos e crianças não pode ultrapassar ${MAX_PARTICIPANTS}`;
  }
  return null;
}

const PARTIAL_PAYMENT_INFO_MESSAGE = "Descreva a negociação do pagamento parcial";

const PaymentDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida")
  .nullable()
  .optional();
const PaymentAmountSchema = z.number().min(0, "Valor inválido").nullable().optional();

const ContractPaymentBaseSchema = z.object({
  paymentStatus: ContractPaymentStatusSchema,
  additionalInfo: z.string().trim().optional().nullable(),
  entryAmount: PaymentAmountSchema,
  entryDate: PaymentDateSchema,
  settlementAmount: PaymentAmountSchema,
  settlementDate: PaymentDateSchema,
  paymentPlan: z.string().nullable().optional(),
  paymentMethod: z.string().nullable().optional(),
  cardInstallments: z.number().int().min(1).max(3).nullable().optional(),
});

export type PartialPaymentFields = {
  paymentStatus: "unpaid" | "partial" | "paid";
  entryAmount?: number | null;
  entryDate?: string | null;
  settlementAmount?: number | null;
  settlementDate?: string | null;
};

export function getPartialPaymentErrors(data: PartialPaymentFields): Record<string, string> {
  if (data.paymentStatus !== "partial") return {};
  const errors: Record<string, string> = {};
  const validDate = (value?: string | null) =>
    !!value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(new Date(`${value}T00:00:00.000Z`).getTime());

  if (!data.entryAmount || data.entryAmount <= 0) errors.entryAmount = "Informe o valor da entrada";
  if (!validDate(data.entryDate)) errors.entryDate = "Informe a data da entrada";
  if (!data.settlementAmount || data.settlementAmount <= 0) errors.settlementAmount = "Informe o valor da quitação";
  if (!validDate(data.settlementDate)) errors.settlementDate = "Informe a data da quitação";
  if (
    !errors.entryDate &&
    !errors.settlementDate &&
    data.settlementDate! < data.entryDate!
  ) {
    errors.settlementDate = "A quitação não pode ser anterior à entrada";
  }
  return errors;
}

export const ContractPaymentSchema = ContractPaymentBaseSchema.extend({
  value: z.number().min(0, "Valor inválido"),
}).refine((data) => data.paymentStatus !== "partial" || !!data.additionalInfo, {
  message: PARTIAL_PAYMENT_INFO_MESSAGE,
  path: ["additionalInfo"],
});

export const UpdateContractPaymentSchema = ContractPaymentBaseSchema.extend({
  value: z.number().min(0, "Valor inválido").nullable(),
}).refine((data) => data.paymentStatus !== "partial" || !!data.additionalInfo, {
  message: PARTIAL_PAYMENT_INFO_MESSAGE,
  path: ["additionalInfo"],
});

export const CreatePartySchema = PartySchema.extend({
  contract: ContractPaymentSchema,
});

export const ContractFieldValuesSchema = z.record(z.string(), z.string());

export const UpdateContractSchema = z.object({
  fieldValues: ContractFieldValuesSchema,
  status: z
    .enum(["draft", "pending", "in_review", "signed", "completed", "cancelled"])
    .optional(),
});

export const PartyPaymentOptionSchema = z.enum(["salon_only", "salon_and_passports"]);

export const PartyBudgetReservationSchema = CustomerSchema.extend({
  cpf: z
    .string()
    .length(11, "CPF deve ter 11 dígitos")
    .regex(/^\d+$/, "CPF deve conter apenas números"),
  date: z.string().datetime(),
  childrenCount: z.number().int().min(0, "Quantidade de crianças inválida"),
  adultsCount: z.number().int().min(0, "Quantidade de adultos inválida"),
  totalParticipants: z
    .number()
    .int()
    .min(1, "Quantidade total de participantes inválida")
    .max(50, "Máximo de 50 participantes no total"),
  paymentOption: PartyPaymentOptionSchema,
  passportSingleCount: z.number().int().min(0, "Quantidade inválida"),
  termsAccepted: z
    .boolean()
    .refine((v) => v === true, "É necessário aceitar os termos e condições"),
})
  .refine((data) => data.totalParticipants === data.childrenCount + data.adultsCount, {
    message:
      "totalParticipants deve ser igual à soma de childrenCount e adultsCount",
    path: ["totalParticipants"],
  })
  .refine((data) => new Date(data.date).getTime() > Date.now(), {
    message: "A data da reserva deve ser no futuro",
    path: ["date"],
  });

export const GuestTypeSchema = z.enum(["child", "adult"]);
export const GuestSchema = z.object({
  name: z.string().trim().min(1, "Nome é obrigatório"),
  type: GuestTypeSchema,
});

export const ServiceSchema = z.object({
  name: z.string().min(1, "Nome é obrigatório"),
  weekdayPrice: z.number().min(0, "Valor inválido"),
  weekendPrice: z.number().min(0, "Valor inválido"),
});

export type ContractPaymentStatusInput = z.infer<typeof ContractPaymentStatusSchema>;
export type ContractVariableTypeInput = z.infer<typeof ContractVariableTypeSchema>;
export type CustomerInput = z.infer<typeof CustomerSchema>;
export type ContractTemplateInput = z.infer<typeof ContractTemplateSchema>;
export type ContractPaymentInput = z.infer<typeof ContractPaymentSchema>;
export type CreatePartyInput = z.infer<typeof CreatePartySchema>;
export type UpdateContractPaymentInput = z.infer<typeof UpdateContractPaymentSchema>;
export type PartyInput = z.infer<typeof PartySchema>;
export type ContractFieldValues = z.infer<typeof ContractFieldValuesSchema>;
export type UpdateContractInput = z.infer<typeof UpdateContractSchema>;
export type PartyPaymentOption = z.infer<typeof PartyPaymentOptionSchema>;
export type PartyBudgetReservationInput = z.infer<typeof PartyBudgetReservationSchema>;
export type GuestType = z.infer<typeof GuestTypeSchema>;
export type GuestInput = z.infer<typeof GuestSchema>;
export type ServiceInput = z.infer<typeof ServiceSchema>;
