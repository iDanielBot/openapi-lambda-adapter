import { APIGatewayProxyStructuredResultV2, Context } from 'aws-lambda'
import { AxiosRequestConfig } from 'axios'
import { AxiosError, HttpMethod, Operation } from 'openapi-client-axios'
import { convertApiGwToAxios, convertAxiosToApiGw } from './openapi-lambda-adapters'

describe('Adapt axios request/response to AWS Lambda Proxy Event/Response', () => {

  describe('Axios request to API GW Proxy Event', () => {
    it('converts axios call with no query or path params', () => {
      // given
      const axiosConfig: AxiosRequestConfig = {
        method: 'get',
        url: '/v1/users',
        data: null,
        headers: {
          Accept: 'application/json, text/plain, */*',
          authorization: 'test'
        }
      }
      const operation: Operation = {
        path: '/v1/users',
        method: HttpMethod.Get,
        responses: {}
      }

      // then
      const event = convertAxiosToApiGw(axiosConfig, operation)
      expect(event.rawPath).toEqual('/v1/users')
      expect(Object.keys(event.headers)).toContain('Accept')
      expect(Object.keys(event.headers)).toContain('authorization')
      expect(event.pathParameters).toEqual({})
      expect(event.queryStringParameters).toEqual({})
      expect(event.rawQueryString).toEqual('')
      expect(event.body).toEqual('')
    })

    it('converts axios call with path params', () => {
      // given
      const axiosConfig: AxiosRequestConfig = {
        method: 'get',
        url: '/v1/users/1108',
      }
      const operation: Operation = {
        path: '/v1/users/{userId}',
        method: HttpMethod.Get,
        responses: {}
      }

      // then
      const event = convertAxiosToApiGw(axiosConfig, operation)
      expect(event.rawPath).toEqual('/v1/users/1108')
      expect(event.pathParameters).toEqual({
        userId: '1108'
      })
      expect(event.queryStringParameters).toEqual({})
    })

    it.each([
      ['/files/{name}.{ext}', '/files/report.pdf', { name: 'report', ext: 'pdf' }],
      ['/files/{name}.{ext}', '/files/a.b.pdf', { name: 'a.b', ext: 'pdf' }],
      ['/pets/{pet-id}', '/pets/1', { 'pet-id': '1' }],
      ['/calc/{a}+{b}', '/calc/1+2', { a: '1', b: '2' }],
      ['/pets/{id}', '/pets/a%2Fb%2020%25', { id: 'a/b 20%' }]
    ])('extracts the path params of %s from %s', (path, url, expected) => {
      const operation: Operation = { path, method: HttpMethod.Get, responses: {} }
      const event = convertAxiosToApiGw({ method: 'get', url }, operation)
      expect(event.pathParameters).toEqual(expected)
      expect(event.rawPath).toEqual(url)
    })

    it('percent-encodes rawQueryString but not queryStringParameters', () => {
      // given
      const params = { q: 'a b&c=d#e', 'filter[name]': 'x', tags: ['1+1', 'ä'] }
      const operation: Operation = { path: '/v1/items', method: HttpMethod.Get, responses: {} }

      // then
      const event = convertAxiosToApiGw({ method: 'get', url: '/v1/items', params }, operation)
      expect(event.queryStringParameters).toEqual({ q: 'a b&c=d#e', 'filter[name]': 'x', tags: '1+1,ä' })
      expect(event.rawQueryString).toEqual('q=a%20b%26c%3Dd%23e&filter%5Bname%5D=x&tags=1%2B1&tags=%C3%A4')
      expect([...new URLSearchParams(event.rawQueryString)]).toEqual([
        ['q', 'a b&c=d#e'],
        ['filter[name]', 'x'],
        ['tags', '1+1'],
        ['tags', 'ä']
      ])
    })

    it('converts axios call with query params', () => {
      // given
      const axiosConfig: AxiosRequestConfig = {
        method: 'get',
        url: '/v1/users',
        params: {
          limit: 20,
          offset: 100
        }
      }
      const operation: Operation = {
        path: '/v1/users',
        method: HttpMethod.Get,
        responses: {}
      }

      // then
      const event = convertAxiosToApiGw(axiosConfig, operation)
      expect(event.pathParameters).toEqual({})
      expect(event.queryStringParameters).toEqual({
        limit: '20',
        offset: '100'
      })
      expect(event.rawQueryString).toEqual('limit=20&offset=100')
    })

    it('converts axios call with null query params', () => {
      // given
      const axiosConfig: AxiosRequestConfig = {
        method: 'get',
        url: '/v1/users',
        params: {
          limit: 20,
          offset: null,
          flag: undefined,
        }
      }
      const operation: Operation = {
        path: '/v1/users',
        method: HttpMethod.Get,
        responses: {}
      }

      // then
      const event = convertAxiosToApiGw(axiosConfig, operation)
      expect(event.pathParameters).toEqual({})
      expect(event.queryStringParameters).toEqual({
        limit: '20',
      })
      expect(event.rawQueryString).toEqual('limit=20')
    })

    it('converts axios call with both path & query params', () => {
      // given
      const axiosConfig: AxiosRequestConfig = {
        method: 'get',
        url: '/v1/users/77/orders/82jh2kal',
        params: {
          flag: true,
          number: 100,
          string: 'age'
        }
      }
      const operation: Operation = {
        path: '/v1/users/{userId}/orders/{orderId}',
        method: HttpMethod.Get,
        responses: {}
      }

      // then
      const event = convertAxiosToApiGw(axiosConfig, operation)
      expect(event.pathParameters).toEqual({
        userId: '77',
        orderId: '82jh2kal'

      })
      expect(event.queryStringParameters).toEqual({
        flag: 'true',
        number: '100',
        string: 'age'
      })
      expect(event.rawQueryString).toEqual('flag=true&number=100&string=age')
    })

    it('converts axios call with multi query params', () => {
      // given
      const axiosConfig: AxiosRequestConfig = {
        method: 'get',
        url: '/v1/users/johnny',
        params: {
          colors: ['red', 'blue'],
          number: 0,
          boolean: false
        }
      }
      const operation: Operation = {
        path: '/v1/users/{username}',
        method: HttpMethod.Get,
        responses: {}
      }

      // then
      const event = convertAxiosToApiGw(axiosConfig, operation)
      expect(event.pathParameters).toEqual({
        username: 'johnny'
      })
      expect(event.queryStringParameters).toEqual({
        colors: 'red,blue',
        number: '0',
        boolean: 'false'
      })
      expect(event.rawQueryString).toEqual('colors=red&colors=blue&number=0&boolean=false')
    })

    it('converts axios call with non-string headers', () => {
      // given
      const axiosConfig: AxiosRequestConfig = {
        method: 'get',
        url: '/v1/users',
        headers: {
          'x-boolean': true,
          'x-number': 100,
          'x-zero': 0,
          'x-object': {
            key: 'value'
          },
          'x-array': ['a', 'b'],
          'x-null': null,
          'x-undefined': undefined,
          'x-string': 'string'
        } as unknown as Record<string, string>
      }
      const operation: Operation = {
        path: '/v1/users',
        method: HttpMethod.Get,
        responses: {}
      }

      // then
      const event = convertAxiosToApiGw(axiosConfig, operation)
      
      expect(event.headers['x-boolean']).toBe('true')
      expect(event.headers['x-number']).toBe('100')
      expect(event.headers['x-zero']).toBe('0')
      expect(event.headers['x-string']).toBe('string')
      expect(event.headers['x-object']).toBe('[object Object]')
      expect(event.headers['x-array']).toBe('a,b')
      expect(event.headers['x-null']).toBeUndefined()
      expect(event.headers['x-undefined']).toBeUndefined()
    })

    it('defaults to lambda arn the user agent when passed in the context', () => {
      // given
      const axiosConfig: AxiosRequestConfig = {
        method: 'get',
        url: '/v1/users',
      }
      const operation: Operation = {
        path: '/v1/users',
        method: HttpMethod.Get,
        responses: {}
      }

      // then
      const event = convertAxiosToApiGw(axiosConfig, operation, {
        invokedFunctionArn: 'arn:aws:lambda:us-east-1:123456789012:function:my-function'
      } as Context)
      
      expect(event.requestContext.authorizer.lambda)
      expect(event.requestContext.http.userAgent).toBe('lambda-invoke-arn:aws:lambda:us-east-1:123456789012:function:my-function')
      expect(event.headers['User-Agent']).toBe('lambda-invoke-arn:aws:lambda:us-east-1:123456789012:function:my-function')
    })

    it('includes the user agent when passed in the request config', () => {
      // given
      const axiosConfig: AxiosRequestConfig = {
        method: 'get',
        url: '/v1/users',
        headers: {
          'User-Agent': 'daniel-api',
        }
      }
      const operation: Operation = {
        path: '/v1/users',
        method: HttpMethod.Get,
        responses: {}
      }

      // then
      const event = convertAxiosToApiGw(axiosConfig, operation, {
        invokedFunctionArn: 'arn:aws:lambda:us-east-1:123456789012:function:my-function'
      } as Context)
      
      expect(event.requestContext.http.userAgent).toBe('daniel-api')
      expect(event.headers['User-Agent']).toBe('daniel-api')
    })

    it('converts axios call with array query params containing strings, undefined, and numbers', () => {
      // given
      const axiosConfig: AxiosRequestConfig = {
        method: 'get',
        url: '/v1/items',
        params: {
          tags: ['foo', undefined, 'bar'],
          ids: [1, 2, undefined, 3],
          empty: [],
          mixed: ['a', 2, undefined, 'b'],
        }
      }
      const operation: Operation = {
        path: '/v1/items',
        method: HttpMethod.Get,
        responses: {}
      }

      // then
      const event = convertAxiosToApiGw(axiosConfig, operation)
      expect(event.queryStringParameters).toEqual({
        tags: 'foo,bar',
        ids: '1,2,3',
        empty: '',
        mixed: 'a,2,b'
      })
      expect(event.rawQueryString).toEqual('tags=foo&tags=bar&ids=1&ids=2&ids=3&empty=&mixed=a&mixed=2&mixed=b')
    })

  })

  describe('Api GW Proxy Response to Axios Response', () => {

    it('converts HTTP 200 to axios response', () => {
      // given
      const user = {
        firstName: 'johnny',
        lastName: 'bravo'
      }
      const axiosConfig: AxiosRequestConfig = {
        method: 'post',
        url: '/v1/users',
        data: { user }
      }
      const apiGwResp: APIGatewayProxyStructuredResultV2 = {
        statusCode: 200,
        body: JSON.stringify({ ...user, id: 571251 }),
        isBase64Encoded: false
      }
      // then
      const axiosResp = convertApiGwToAxios(apiGwResp, axiosConfig)
      expect(axiosResp.config).toEqual(axiosConfig)
      expect(axiosResp.status).toEqual(200)
      expect(axiosResp.statusText).toEqual('OK')
      expect(axiosResp.data).toEqual({
        ...user,
        id: 571251
      })
    })

    it('converts HTTP 201 to axios response', () => {
      // given
      const user = {
        firstName: 'johnny',
        lastName: 'bravo'
      }
      const axiosConfig: AxiosRequestConfig = {
        method: 'PUT',
        url: '/v1/users/11',
        data: { user }
      }
      const apiGwResp: APIGatewayProxyStructuredResultV2 = {
        statusCode: 201,
        body: JSON.stringify({ ...user, id: 11 }),
        isBase64Encoded: false
      }
      // then
      const axiosResp = convertApiGwToAxios(apiGwResp, axiosConfig)
      expect(axiosResp.config).toEqual(axiosConfig)
      expect(axiosResp.status).toEqual(201)
      expect(axiosResp.statusText).toEqual('Created')
      expect(axiosResp.data).toEqual({
        ...user,
        id: 11
      })
    })

    it('converts HTTP 204 to axios response', () => {
      // given
      const axiosConfig: AxiosRequestConfig = {
        method: 'post',
        url: '/v1/users',
        data: {}
      }
      const apiGwResp: APIGatewayProxyStructuredResultV2 = {
        statusCode: 204,
        isBase64Encoded: false
      }
      // then
      const axiosResp = convertApiGwToAxios(apiGwResp, axiosConfig)
      expect(axiosResp.config).toEqual(axiosConfig)
      expect(axiosResp.status).toEqual(204)
      expect(axiosResp.statusText).toEqual('No Content')
      expect(axiosResp.data).toBeUndefined()
    })

    it('converts HTTP 400 to axios response', () => {
      // given
      const user = {
        firstName: 'johnny',
        lastName: 'bravo'
      }
      const axiosConfig: AxiosRequestConfig = {
        method: 'post',
        url: '/v1/users',
        data: { user }
      }
      const apiGwResp: APIGatewayProxyStructuredResultV2 = {
        statusCode: 400,
        body: JSON.stringify({ message: 'email is mandatory' }),
        isBase64Encoded: false
      }

      // then
      try {
        convertApiGwToAxios(apiGwResp, axiosConfig)
        expect('Should have thrown error').toEqual('No error was thrown')
      } catch (err) {
        const error = err as AxiosError
        expect(error.isAxiosError).toBeTruthy()
        expect(error.message).toEqual('Request failed with status code 400')
        expect(error.response?.config).toEqual(axiosConfig)
        expect(error.response?.status).toEqual(400)
        expect(error.response?.statusText).toEqual('Bad Request')
      }

    })

    it('converts HTTP 403 to axios response', () => {
      // given
      const user = {
        firstName: 'johnny',
        lastName: 'bravo'
      }
      const axiosConfig: AxiosRequestConfig = {
        method: 'post',
        url: '/v1/users',
        data: { user }
      }
      const apiGwResp: APIGatewayProxyStructuredResultV2 = {
        statusCode: 403,
        body: 'Forbidden',
        isBase64Encoded: false
      }

      // then
      try {
        convertApiGwToAxios(apiGwResp, axiosConfig)
        expect('Should have thrown error').toEqual('No error was thrown')
      } catch (err) {
        const error = err as AxiosError
        expect(error.isAxiosError).toBeTruthy()
        expect(error.message).toEqual('Request failed with status code 403')
        expect(error.response?.config).toEqual(axiosConfig)
        expect(error.response?.status).toEqual(403)
        expect(error.response?.statusText).toEqual('Forbidden')
      }

    })

    it('converts HTTP 404 to axios response', () => {
      // given
      const axiosConfig: AxiosRequestConfig = {
        method: 'get',
        url: '/v1/users/johnny'
      }
      const apiGwResp: APIGatewayProxyStructuredResultV2 = {
        statusCode: 404,
        isBase64Encoded: true
      }

      // then
      try {
        const axiosResp = convertApiGwToAxios(apiGwResp, axiosConfig)
        expect('Should have thrown error').toEqual('No error was thrown')
      } catch (err) {
        const error = err as AxiosError
        expect(error.isAxiosError).toBeTruthy()
        expect(error.message).toEqual('Request failed with status code 404')
        expect(error.response?.config).toEqual(axiosConfig)
        expect(error.response?.status).toEqual(404)
        expect(error.response?.statusText).toEqual('Not Found')
      }

    })

    it('converts HTTP 409 to axios response', () => {
      // given
      const axiosConfig: AxiosRequestConfig = {
        method: 'patch',
        url: '/v1/users/johnny',
      }
      const apiGwResp: APIGatewayProxyStructuredResultV2 = {
        statusCode: 409,
        body: JSON.stringify({ message: 'User johnny was updated in the meantime. Please refresh' })
      }

      // then
      try {
        const axiosResp = convertApiGwToAxios(apiGwResp, axiosConfig)
        expect('Should have thrown error').toEqual('No error was thrown')
      } catch (err) {
        const error = err as AxiosError
        expect(error.isAxiosError).toBeTruthy()
        expect(error.message).toEqual('Request failed with status code 409')
        expect(error.response?.config).toEqual(axiosConfig)
        expect(error.response?.status).toEqual(409)
        expect(error.response?.statusText).toEqual('Conflict')
        expect(error.response?.data).toEqual({
          message: 'User johnny was updated in the meantime. Please refresh'
        })
      }
    })

    it('converts HTTP 500 to axios response', () => {
      // given
      const axiosConfig: AxiosRequestConfig = {
        method: 'patch',
        url: '/v1/users/johnny',
      }
      const apiGwResp: APIGatewayProxyStructuredResultV2 = {
        statusCode: 500,
        body: JSON.stringify({ message: 'Internal server error.' })
      }

      // then
      try {
        const axiosResp = convertApiGwToAxios(apiGwResp, axiosConfig)
        expect('Should have thrown error').toEqual('No error was thrown')
      } catch (err) {
        const error = err as AxiosError
        expect(error.isAxiosError).toBeTruthy()
        expect(error.message).toEqual('Request failed with status code 500')
        expect(error.response?.config).toEqual(axiosConfig)
        expect(error.response?.status).toEqual(500)
        expect(error.response?.statusText).toEqual('Internal Server Error')
        expect(error.response?.data).toEqual({
          message: 'Internal server error.'
        })
      }

    })

  })

})
