import { z } from "zod";

export const PROJECT_VERSION = 1;

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);

const styleSchema = z.object({
  font: z.enum(["khmer", "sans", "serif", "display", "rounded", "mono", "script"]),
  sizePct: z.number().min(1).max(30),
  weight: z.number().min(100).max(900),
  color: hex,
  highlightColor: hex,
  highlight: z.enum(["none", "line", "word"]),
  outline: z.number().min(0).max(20),
  outlineColor: hex,
  shadow: z.number().min(0).max(100),
  align: z.enum(["left", "center", "right"]),
  posY: z.number().min(0).max(1),
  maxWidth: z.number().min(0.2).max(1),
  lineHeight: z.number().min(0.8).max(3),
  uppercase: z.boolean(),
  showNext: z.boolean(),
  fade: z.number().min(0).max(2),
});

const lineSchema = z.object({
  id: z.string().max(64),
  text: z.string().max(2000),
  start: z.number().min(0).nullable(),
  end: z.number().min(0).nullable(),
  endManual: z.boolean().optional(),
});

/** The JSON half of a project. Media (audio, background) travels beside it. */
export const projectSchema = z.object({
  version: z.literal(PROJECT_VERSION),
  savedAt: z.number(),
  title: z.string().max(300).optional(),
  audio: z.object({ fileName: z.string().max(300), mime: z.string().max(100) }).nullable(),
  lrcMeta: z.record(z.string(), z.string()),
  lines: z.array(lineSchema).max(5000),
  /** partial so older files keep loading when new style fields appear */
  style: styleSchema.partial(),
  background: z.object({
    kind: z.enum(["color", "image", "video"]),
    color: hex,
    dim: z.number().min(0).max(0.9),
    fileName: z.string().max(300).nullable(),
    mime: z.string().max(100).nullable(),
  }),
  aspect: z.enum(["16:9", "9:16", "1:1"]),
  timeline: z
    .object({ pps: z.number(), snapOn: z.boolean(), snapStep: z.number() })
    .partial()
    .optional(),
});

export type ProjectData = z.infer<typeof projectSchema>;
