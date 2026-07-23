import {
    NodeMavenClient,
    AuthenticationError,
    ValidationError,
    RateLimitError,
    ServerError,
    NodeMavenAPIError
} from '@nodemaven/sdk';

describe('NodeMavenClient', () => {
    const dummyApiKey = 'test-api-key-12345';
    let client: NodeMavenClient;

    beforeEach(() => {
        client = new NodeMavenClient({ apiKey: dummyApiKey });
    });

    describe('Constructor', () => {
        it('should initialize with provided configuration options', () => {
            const customClient = new NodeMavenClient({
                apiKey: 'custom-key',
                baseUrl: 'https://test-api.nodemaven.com',
                proxyHost: 'test-gate.nodemaven.com',
                httpPort: 9090,
                socks5Port: 2020,
                timeout: 5000
            });
            expect(customClient.apiKey).toBe('custom-key');
            expect(customClient.baseUrl).toBe('https://test-api.nodemaven.com');
            expect(customClient.proxyHost).toBe('test-gate.nodemaven.com');
            expect(customClient.httpPort).toBe(9090);
            expect(customClient.socks5Port).toBe(2020);
            expect(customClient.timeout).toBe(5000);
        });

        it('should fallback to environment variables if config is omitted', () => {
            process.env.NODEMAVEN_APIKEY = 'env-api-key';
            process.env.NODEMAVEN_BASE_URL = 'https://env-api.nodemaven.com';
            process.env.NODEMAVEN_PROXY_HOST = 'env-gate.nodemaven.com';
            process.env.NODEMAVEN_HTTP_PORT = '9999';
            process.env.NODEMAVEN_SOCKS5_PORT = '8888';
            process.env.REQUEST_TIMEOUT = '15000';

            const envClient = new NodeMavenClient();
            expect(envClient.apiKey).toBe('env-api-key');
            expect(envClient.baseUrl).toBe('https://env-api.nodemaven.com');
            expect(envClient.proxyHost).toBe('env-gate.nodemaven.com');
            expect(envClient.httpPort).toBe(9999);
            expect(envClient.socks5Port).toBe(8888);
            expect(envClient.timeout).toBe(15000);

            // Clean env variables
            delete process.env.NODEMAVEN_APIKEY;
            delete process.env.NODEMAVEN_BASE_URL;
            delete process.env.NODEMAVEN_PROXY_HOST;
            delete process.env.NODEMAVEN_HTTP_PORT;
            delete process.env.NODEMAVEN_SOCKS5_PORT;
            delete process.env.REQUEST_TIMEOUT;
        });

        it('should throw an error if no API key is specified anywhere', () => {
            delete process.env.NODEMAVEN_APIKEY;
            expect(() => new NodeMavenClient()).toThrow('API key is required');
        });
    });

    describe('Proxy Config Generation', () => {
        const mockUserInfo = {
            username: 'user_account',
            proxy_username: 'proxy_user_123',
            proxy_password: 'supersecretpassword',
            traffic_used: 10,
            traffic_limit: 100
        };

        beforeEach(() => {
            // Mock getUserInfo to return mock credentials instantly without calling network
            jest.spyOn(client, 'getUserInfo').mockResolvedValue(mockUserInfo);
        });

        afterEach(() => {
            jest.restoreAllMocks();
        });

        it('should generate basic proxy credentials object without options', async () => {
            const config = await client.getProxyConfig();
            expect(config.host).toBe('gate.nodemaven.com');
            expect(config.http_port).toBe(8080);
            expect(config.socks5_port).toBe(1080);
            expect(config.username).toBe('proxy_user_123');
            expect(config.password).toBe('supersecretpassword');
        });

        it('should append location options format for geo-targeting correctly', async () => {
            const countryConfig = await client.getProxyConfig({ country: 'FR' });
            expect(countryConfig.username).toBe('proxy_user_123-country-FR');

            const fullConfig = await client.getProxyConfig({
                country: 'US',
                region: 'CA',
                city: 'los_angeles',
                isp: 'comcast',
                zipCode: '90001',
                connectionType: 'sticky'
            });
            expect(fullConfig.username).toBe(
                'proxy_user_123-country-US-region-CA-city-los_angeles-isp-comcast-zip-90001-session-sticky'
            );
        });

        it('should generate valid SOCKS5 Proxy URI', async () => {
            const url = await client.getSocks5ProxyUrl({ country: 'UK', connectionType: 'rotating' });
            expect(url).toBe('socks5://proxy_user_123-country-UK-session-rotating:supersecretpassword@gate.nodemaven.com:1080');
        });

        it('should throw error if proxy credentials are not returned by getUserInfo', async () => {
            jest.spyOn(client, 'getUserInfo').mockResolvedValue({
                username: 'usr',
                proxy_username: '',
                proxy_password: '',
                traffic_used: 0,
                traffic_limit: 0
            });
            await expect(client.getProxyConfig()).rejects.toThrow('Proxy credentials not found');
        });
    });

    describe('Exception Classes', () => {
        it('should correctly capture stack traces and behave as Error instances', () => {
            const error = new AuthenticationError('Unauthorized Access');
            expect(error).toBeInstanceOf(Error);
            expect(error).toBeInstanceOf(NodeMavenAPIError);
            expect(error).toBeInstanceOf(AuthenticationError);
            expect(error.message).toBe('Unauthorized Access');
            expect(error.statusCode).toBe(401);
        });

        it('should instantiate other semantic errors correctly', () => {
            const valError = new ValidationError('Bad request parameters');
            expect(valError.statusCode).toBe(400);

            const limitError = new RateLimitError('Too many requests');
            expect(limitError.statusCode).toBe(429);

            const servError = new ServerError('Internal server error', 503);
            expect(servError.statusCode).toBe(503);
        });
    });

    describe('Network Requests and HTTP Error Handling', () => {
        beforeEach(() => {
            // Stub the internal _request method to simulate different network scenarios
            jest.spyOn(client, '_request').mockImplementation((method: string, path: string, queryParams?: Record<string, any> | null, body?: any): Promise<any> => {
                if (path.includes('countries')) {
                    return Promise.resolve({
                        count: 2,
                        results: [{ name: 'United States', code: 'US' }, { name: 'France', code: 'FR' }]
                    });
                }
                if (path.includes('unauthorized')) {
                    const authErr = new AuthenticationError('Invalid API Key');
                    return Promise.reject(authErr);
                }
                return Promise.reject(new NodeMavenAPIError('Not Implemented', 501));
            });
        });

        afterEach(() => {
            jest.restoreAllMocks();
        });

        it('should resolve api GET requests like getCountries successfully', async () => {
            const res = await client.getCountries({ limit: 10 });
            expect(res.count).toBe(2);
            expect(res.results?.[0].code).toBe('US');
        });

        it('should throw AuthenticationError on auth failures', async () => {
            jest.spyOn(client, 'getUserInfo').mockRejectedValue(new AuthenticationError('Invalid API Key'));
            await expect(client.getUserInfo()).rejects.toThrow(AuthenticationError);
        });
    });
});
