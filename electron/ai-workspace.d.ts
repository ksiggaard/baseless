export interface WorkspaceSkill { slug: string; name: string; content: string; }
export interface WorkspaceAi { instructions: string; memory: string; skills: WorkspaceSkill[]; }
export interface AiChatMessage { role: string; content?: string; [k: string]: unknown; }
export interface AiChat { id: string; title: string; createdAt: string; updatedAt: string; messages: AiChatMessage[]; }
export declare const WORKSPACE_INSTRUCTIONS_REL: string;
export declare const WORKSPACE_MEMORY_REL: string;
export declare const WORKSPACE_SKILLS_REL: string;
export declare const LOCAL_CHATS_REL: string;
export declare function slugifySkillName(name: string): string;
export declare function assertWorkspaceWritable(root: string | null | undefined): void;
export declare function readWorkspaceAi(root: string | null | undefined): WorkspaceAi;
export declare function writeWorkspaceInstructions(root: string, content: string): WorkspaceAi;
export declare function writeWorkspaceMemory(root: string, content: string): WorkspaceAi;
export declare function saveWorkspaceSkill(root: string, input: { name: string; content?: string; previousSlug?: string }): WorkspaceSkill;
export declare function deleteWorkspaceSkill(root: string, slug: string): WorkspaceAi;
export declare function readClientMemory(file: string): string;
export declare function writeClientMemory(file: string, content: string): string;
export declare function readAiChats(root: string | null | undefined): AiChat[];
export declare function writeAiChats(root: string, chats: AiChat[]): AiChat[];
