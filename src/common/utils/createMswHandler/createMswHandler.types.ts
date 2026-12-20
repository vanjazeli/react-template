import type { DefaultBodyType, HttpResponseResolver, PathParams } from 'msw'

export type HttpMethodT = 'get' | 'post' | 'put' | 'patch' | 'delete' | 'options' | 'head'

export type CreateMswHandlerOptionsT<DtoT extends DefaultBodyType, PayloadT extends DefaultBodyType, ParamsT extends PathParams> = {
  url: string
  method: HttpMethodT
  handler: HttpResponseResolver<ParamsT, PayloadT, DtoT>
  delay?: number
}
