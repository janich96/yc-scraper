const https = require('https');
const http = require('http');
const { URL } = require('url');

// Custom Exception Classes
class NodeMavenAPIError extends Error {
    constructor(message, statusCode = null, response = null) {
        super(message);
        this.name = this.constructor.name;
        this.statusCode = statusCode;
        this.response = response;
        Error.captureStackTrace(this, this.constructor);
    }
}

class AuthenticationError extends NodeMavenAPIError {
    constructor(message, response = null) {
        super(message, 401, response);
    }
}

class ValidationError extends NodeMavenAPIError {
    constructor(message, response = null) {
        super(message, 400, response);
    }
}

class NotFoundError extends NodeMavenAPIError {
    constructor(message, response = null) {
        super(message, 404, response);
    }
}

class RateLimitError extends NodeMavenAPIError {
    constructor(message, response = null) {
        super(message, 429, response);
    }
}

class ServerError extends NodeMavenAPIError {
    constructor(message, statusCode = 500, response = null) {
        super(message, statusCode, response);
    }
}

function getErrorForStatus(statusCode, message, response = null) {
    switch (statusCode) {
        case 400:
            return new ValidationError(message, response);
        case 401:
        case 403:
            return new AuthenticationError(message, response);
        case 404:
            return new NotFoundError(message, response);
        case 429:
            return new RateLimitError(message, response);
        default:
            if (statusCode >= 500) {
                return new ServerError(message, statusCode, response);
            }
            return new NodeMavenAPIError(message, statusCode, response);
    }
}

// Client Implementation
class NodeMavenClient {
    constructor(config = {}) {
        this.apiKey = config.apiKey || process.env.NODEMAVEN_APIKEY;
        if (!this.apiKey) {
            throw new Error('API key is required. Set NODEMAVEN_APIKEY environment variable or pass apiKey in configuration options.');
        }

        this.baseUrl = config.baseUrl || process.env.NODEMAVEN_BASE_URL || 'https://dashboard.nodemaven.com';
        this.proxyHost = config.proxyHost || process.env.NODEMAVEN_PROXY_HOST || 'gate.nodemaven.com';
        this.httpPort = config.httpPort || parseInt(process.env.NODEMAVEN_HTTP_PORT || '8080', 10);
        this.socks5Port = config.socks5Port || parseInt(process.env.NODEMAVEN_SOCKS5_PORT || '1080', 10);
        this.timeout = config.timeout || parseInt(process.env.REQUEST_TIMEOUT || '30000', 10);
    }

    /**
     * Helper class to execute HTTP GET/POST API requests using native Node.js libraries.
     */
    async _request(method, path, queryParams = null, body = null) {
        return new Promise((resolve, reject) => {
            try {
                const url = new URL(path, this.baseUrl);
                if (queryParams) {
                    Object.entries(queryParams).forEach(([key, val]) => {
                        if (val !== undefined && val !== null && val !== '') {
                            url.searchParams.append(key, val.toString());
                        }
                    });
                }

                const protocol = url.protocol === 'https:' ? https : http;

                const options = {
                    hostname: url.hostname,
                    port: url.port,
                    path: url.pathname + url.search,
                    method: method.toUpperCase(),
                    headers: {
                        'Authorization': `x-api-key ${this.apiKey}`,
                        'Content-Type': 'application/json',
                        'Accept': 'application/json',
                        'User-Agent': 'NodeMaven-JavaScript-Client/1.0.0'
                    },
                    timeout: this.timeout
                };

                let requestBodyJson = null;
                if (body) {
                    requestBodyJson = JSON.stringify(body);
                    options.headers['Content-Length'] = Buffer.byteLength(requestBodyJson);
                }

                const req = protocol.request(options, (res) => {
                    let chunks = '';
                    res.on('data', (c) => chunks += c);
                    res.on('end', () => {
                        let data = chunks;
                        if (chunks.length > 0) {
                            try {
                                data = JSON.parse(chunks);
                            } catch (e) {
                                // Return string if not JSON
                            }
                        }

                        if (res.statusCode >= 200 && res.statusCode < 300) {
                            resolve(data);
                        } else {
                            const errMsg = (data && (data.detail || data.message || data.error)) || `HTTP error ${res.statusCode}`;
                            reject(getErrorForStatus(res.statusCode, errMsg, data));
                        }
                    });
                });

                req.on('error', (err) => {
                    reject(new NodeMavenAPIError(`Request failed: ${err.message}`, null));
                });

                req.on('timeout', () => {
                    req.destroy();
                    reject(new NodeMavenAPIError(`Request timed out after ${this.timeout}ms`, null));
                });

                if (requestBodyJson) {
                    req.write(requestBodyJson);
                }
                req.end();

            } catch (err) {
                reject(new NodeMavenAPIError(`Request setup failed: ${err.message}`, null));
            }
        });
    }

    async getUserInfo() {
        return this._request('GET', '/api/v2/base/users/me');
    }

    async getCountries(options = {}) {
        const query = {
            limit: options.limit,
            offset: options.offset,
            name: options.name,
            code: options.code,
            connection_type: options.connectionType || 'residential'
        };
        return this._request('GET', '/api/v2/base/locations/countries/', query);
    }

    async getRegions(options = {}) {
        const query = {
            limit: options.limit,
            offset: options.offset,
            country__code: options.countryCode,
            name: options.name,
            code: options.code,
            connection_type: options.connectionType || 'residential'
        };
        return this._request('GET', '/api/v2/base/locations/regions/', query);
    }

    async getCities(options = {}) {
        const query = {
            limit: options.limit,
            offset: options.offset,
            country__code: options.countryCode,
            region__code: options.regionCode,
            name: options.name,
            code: options.code,
            connection_type: options.connectionType || 'residential'
        };
        return this._request('GET', '/api/v2/base/locations/cities/', query);
    }

    async getIsps(options = {}) {
        const query = {
            limit: options.limit,
            offset: options.offset,
            country__code: options.countryCode,
            region__code: options.regionCode,
            city__code: options.cityCode,
            name: options.name,
            connection_type: options.connectionType || 'residential'
        };
        return this._request('GET', '/api/v2/base/locations/isps/', query);
    }

    async getStatistics(options = {}) {
        const query = {
            start_date: options.startDate,
            end_date: options.endDate,
            group_by: options.groupBy || 'day'
        };
        return this._request('GET', '/api/v2/base/statistics/', query);
    }

    async getProxyConfig(options = {}) {
        const userInfo = await this.getUserInfo();
        if (!userInfo.proxy_username || !userInfo.proxy_password) {
            throw new Error('Proxy credentials not found in user account info response.');
        }

        const config = {
            host: this.proxyHost,
            http_port: this.httpPort,
            socks5_port: this.socks5Port,
            username: userInfo.proxy_username,
            password: userInfo.proxy_password
        };

        const locationParams = [];
        const country = options.countryCode || options.country;
        if (country) locationParams.push(`country-${country}`);

        const region = options.regionCode || options.region;
        if (region) locationParams.push(`region-${region}`);

        const city = options.cityCode || options.city;
        if (city) locationParams.push(`city-${city}`);

        if (options.isp) locationParams.push(`isp-${options.isp}`);

        const zip = options.zipCode || options.zip_code;
        if (zip) locationParams.push(`zip-${zip}`);

        const connection = options.connectionType || options.connection_type || options.session;
        if (connection) locationParams.push(`session-${connection}`);

        if (locationParams.length > 0) {
            config.username = `${userInfo.proxy_username}-${locationParams.join('-')}`;
        }

        return config;
    }

    async getSocks5ProxyUrl(options = {}) {
        const config = await this.getProxyConfig(options);
        return `socks5://${config.username}:${config.password}@${config.host}:${config.socks5_port}`;
    }
}

module.exports = {
    NodeMavenClient,
    NodeMavenAPIError,
    AuthenticationError,
    ValidationError,
    NotFoundError,
    RateLimitError,
    ServerError
};
