import { CreateDispatchBody } from '@/lib/api/generated/zod/outreach/outreach.zod';

/** Dağıtım kanalları (sözleşme `DispatchBody.channels`; WEB-011). */
export const DISPATCH_CHANNELS = CreateDispatchBody.shape.channels.element.options;

export type DispatchChannel = (typeof DISPATCH_CHANNELS)[number];

/** Ticari ileti (6563) uygulama içine gitmez (sözleşme: "a commercial dispatch: push and email only"). */
export function dispatchChannels(commercial: boolean): readonly DispatchChannel[] {
  return commercial ? DISPATCH_CHANNELS.filter((c) => c !== 'in_app') : DISPATCH_CHANNELS;
}
