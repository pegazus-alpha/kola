import { computeWake, suggestFollowUp, type ContactState, type Wake } from '@kola/core';
import type { Contact, Message, Organization } from '../../db/schema.js';

/** État d'une fiche tel que le moteur de @kola/core le lit. */
export function toState(c: Contact): ContactState {
  return {
    name: c.name,
    stage: c.stage,
    createdAt: c.createdAt,
    lastInboundAt: c.lastInboundAt,
    lastOutboundAt: c.lastOutboundAt,
    lastIntent: c.lastIntent as ContactState['lastIntent'],
    quoteAmount: c.quoteAmount,
    quoteSentAt: c.quoteSentAt,
    promiseDate: c.promiseDate,
    contractEnd: c.contractEnd,
    paymentDue: c.paymentDue,
    snoozedUntil: c.snoozedUntil,
    cooldownUntil: c.cooldownUntil,
    manualWake: c.manualWake,
    followUpsWithoutReply: c.followUpsWithoutReply,
    handoff: c.handoff,
  };
}

export interface WakeView {
  level: Wake['level'];
  key: Wake['key'];
  label: string;
  due: boolean;
  date: string;
  overdueDays: number;
  reason: string;
}

export interface MessageView {
  id: string;
  direction: 'in' | 'out';
  author: Message['author'];
  body: string;
  delivered: boolean;
  sentAt: string;
}

export interface ContactView {
  id: string;
  phone: string;
  name: string;
  company: string;
  notes: string;
  source: Contact['source'];
  stage: Contact['stage'];
  quoteAmount: number | null;
  promiseDate: string | null;
  contractEnd: string | null;
  paymentDue: Contact['paymentDue'];
  handoff: Contact['handoff'];
  createdAt: string;
  wake: WakeView | null;
  /** Message de relance proposé quand la relance est due aujourd'hui. */
  suggestion: string | null;
  lastMessage: MessageView | null;
}

export function messageView(m: Message): MessageView {
  return { id: m.id, direction: m.direction, author: m.author, body: m.body, delivered: m.delivered, sentAt: m.sentAt.toISOString() };
}

export function contactView(c: Contact, ctx: { now: Date; threshold: number; org: Organization; lastMessage?: Message | null }): ContactView {
  const state = toState(c);
  const wake = computeWake(state, ctx.now, { threshold: ctx.threshold });
  return {
    id: c.id,
    phone: c.phone,
    name: c.name,
    company: c.company,
    notes: c.notes,
    source: c.source,
    stage: c.stage,
    quoteAmount: c.quoteAmount,
    promiseDate: c.promiseDate,
    contractEnd: c.contractEnd,
    paymentDue: c.paymentDue,
    handoff: c.handoff,
    createdAt: c.createdAt.toISOString(),
    wake: wake && {
      level: wake.level,
      key: wake.key,
      label: wake.label,
      due: wake.due,
      date: wake.wakeDate.toISOString(),
      overdueDays: wake.overdueDays,
      reason: wake.reason,
    },
    suggestion: wake?.due ? suggestFollowUp(state, wake, { name: ctx.org.name, ownerName: ctx.org.ownerName }) : null,
    lastMessage: ctx.lastMessage ? messageView(ctx.lastMessage) : null,
  };
}
