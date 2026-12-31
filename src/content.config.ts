import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

// 文章集合：Agent 搭建 / 免费资源 / 随笔
const posts = defineCollection({
  loader: glob({
    pattern: '**/*.md',
    base: './src/content/posts',
    generateId: ({ entry }) => entry.replace(/\.md$/, ''),
  }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    category: z.enum(['agents', 'freebies', 'notes']),
    description: z.string(),
    tags: z.array(z.string()).default([]),
    draft: z.boolean().default(false),
  }),
});

// GitHub 项目集合
const projects = defineCollection({
  loader: glob({
    pattern: '**/*.md',
    base: './src/content/projects',
    generateId: ({ entry }) => entry.replace(/\.md$/, ''),
  }),
  schema: z.object({
    title: z.string(),
    repoUrl: z.string(),
    description: z.string(),
    tech: z.array(z.string()).default([]),
    featured: z.boolean().default(false),
    date: z.coerce.date(),
  }),
});

export const collections = { posts, projects };
