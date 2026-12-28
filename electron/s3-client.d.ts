export declare function normalizeS3Endpoint(endpoint: unknown): string;
export declare function buildS3Url(config: any, key?: string, query?: Record<string, any> | null): string;
export declare function signAwsV4(input?: Record<string, any>): Record<string, string>;
export declare function s3Request(config: any, opts?: Record<string, any>): Promise<any>;
export declare function putObject(config: any, key: string, body: any, opts?: Record<string, any>): Promise<any>;
export declare function getObject(config: any, key: string, opts?: Record<string, any>): Promise<any>;
export declare function deleteObject(config: any, key: string, opts?: Record<string, any>): Promise<any>;
export declare function testConnection(config: any, opts?: Record<string, any>): Promise<any>;
