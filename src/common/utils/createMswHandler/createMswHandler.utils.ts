import { http, delay as mswDelay, type DefaultBodyType, type HttpResponseResolver, type PathParams } from 'msw'

import { BACKEND_URL } from '@/common/consts/backendUrl.consts'
import type { CreateMswHandlerOptionsT } from '@/common/utils/createMswHandler/createMswHandler.types'

export const createMswHandler = <
  DtoT extends DefaultBodyType = DefaultBodyType,
  PayloadT extends DefaultBodyType = DefaultBodyType,
  ParamsT extends PathParams = PathParams,
>({
  url,
  method,
  handler,
  delay = 1000,
}: CreateMswHandlerOptionsT<DtoT, PayloadT, ParamsT>) => {
  const fullUrl = `${BACKEND_URL}/${url.replace(/^\//, '')}`

  const wrappedHandler: HttpResponseResolver<ParamsT, PayloadT, DtoT> = async input => {
    await mswDelay(delay)
    return handler(input)
  }

  return http[method]<ParamsT, PayloadT, DtoT>(fullUrl, wrappedHandler)
}
