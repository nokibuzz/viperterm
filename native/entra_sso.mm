// Microsoft Entra single sign-on for ViperTerm's browser panel (macOS).
//
// The browser panel is Chromium with its own network stack, so the Microsoft Enterprise SSO plug-in
// (Company Portal, Platform SSO) does not see its requests. This module asks the plug-in directly, through
// Apple's AuthenticationServices API, for the headers it gives a browser that signs in to
// login.microsoftonline.com: the same "get_sso_cookies" request Firefox makes (netwerk/protocol/http/
// MicrosoftEntraSSOUtils.mm, MPL-2.0). The plug-in decides whether ViperTerm may get them (its AppAllowList
// and the company's policy); nothing is forged, and the headers go only to Microsoft's sign-in host.
//
// Plain N-API (node_api.h), so one universal binary works in every Electron version.

#import <AuthenticationServices/AuthenticationServices.h>
#import <Foundation/Foundation.h>
#include <node_api.h>

#include <string>
#include <utility>
#include <vector>

namespace {

struct Result {
  bool ok = false;
  std::string error;
  std::vector<std::pair<std::string, std::string>> headers;
};

std::string str(NSString *s) { return s ? std::string([s UTF8String] ?: "") : std::string(); }

void CallJs(napi_env env, napi_value callback, void * /*context*/, void *data) {
  Result *r = static_cast<Result *>(data);
  if (env && callback) {
    napi_value undefined, err, headers;
    napi_get_undefined(env, &undefined);
    if (r->ok) {
      napi_get_null(env, &err);
      napi_create_object(env, &headers);
      for (const auto &h : r->headers) {
        napi_value v;
        napi_create_string_utf8(env, h.second.c_str(), h.second.size(), &v);
        napi_set_named_property(env, headers, h.first.c_str(), v);
      }
    } else {
      napi_create_string_utf8(env, r->error.c_str(), r->error.size(), &err);
      napi_get_null(env, &headers);
    }
    napi_value argv[2] = {err, headers};
    napi_call_function(env, undefined, callback, 2, argv, nullptr);
  }
  delete r;
}

}  // namespace

API_AVAILABLE(macos(13.3))
@interface VTEntraRequest : NSObject <ASAuthorizationControllerDelegate>
@property(nonatomic, assign) napi_threadsafe_function tsfn;
@property(nonatomic, strong) ASAuthorizationController *controller;
@property(nonatomic, strong) VTEntraRequest *keepAlive;
@end

@implementation VTEntraRequest

- (void)finish:(Result *)r {
  napi_threadsafe_function fn = self.tsfn;
  self.tsfn = nullptr;
  if (fn) {
    napi_call_threadsafe_function(fn, r, napi_tsfn_blocking);
    napi_release_threadsafe_function(fn, napi_tsfn_release);
  } else {
    delete r;
  }
  self.controller = nil;
  self.keepAlive = nil;
}

- (void)authorizationController:(ASAuthorizationController *)controller
    didCompleteWithAuthorization:(ASAuthorization *)authorization {
  Result *r = new Result();
  id credential = authorization.credential;
  if (![credential isKindOfClass:[ASAuthorizationSingleSignOnCredential class]]) {
    r->error = "unexpected answer from the SSO extension";
    return [self finish:r];
  }
  NSHTTPURLResponse *response = ((ASAuthorizationSingleSignOnCredential *)credential).authenticatedResponse;
  id cookies = response.allHeaderFields[@"sso_cookies"];
  if (![cookies isKindOfClass:[NSString class]]) {
    r->error = "the SSO extension answered without sso_cookies";
    return [self finish:r];
  }
  NSError *jsonError = nil;
  id json = [NSJSONSerialization JSONObjectWithData:[(NSString *)cookies dataUsingEncoding:NSUTF8StringEncoding]
                                            options:0
                                              error:&jsonError];
  if (![json isKindOfClass:[NSDictionary class]]) {
    r->error = "the SSO extension's sso_cookies is not JSON";
    return [self finish:r];
  }
  // {"device_headers":[{"header":{"x-ms-DeviceCredential":"…"}}],"prt_headers":[{"header":{"x-ms-RefreshTokenCredential":"…"}}]}
  for (NSString *group in @[ @"device_headers", @"prt_headers" ]) {
    id list = ((NSDictionary *)json)[group];
    if (![list isKindOfClass:[NSArray class]]) continue;
    for (id item in (NSArray *)list) {
      if (![item isKindOfClass:[NSDictionary class]]) continue;
      id header = ((NSDictionary *)item)[@"header"];
      if (![header isKindOfClass:[NSDictionary class]]) continue;
      [(NSDictionary *)header enumerateKeysAndObjectsUsingBlock:^(id key, id value, BOOL *stop) {
        if ([key isKindOfClass:[NSString class]] && [value isKindOfClass:[NSString class]])
          r->headers.emplace_back(str((NSString *)key), str((NSString *)value));
      }];
    }
  }
  r->ok = true;
  [self finish:r];
}

- (void)authorizationController:(ASAuthorizationController *)controller didCompleteWithError:(NSError *)error {
  Result *r = new Result();
  r->error = str([NSString stringWithFormat:@"%@ %ld: %@", error.domain, (long)error.code, error.localizedDescription]);
  [self finish:r];
}

@end

namespace {

NSURL *IdentityProvider() { return [NSURL URLWithString:@"https://login.microsoftonline.com/common"]; }

// available(): true when this Mac has an SSO extension for Microsoft sign-in that this app may call.
napi_value Available(napi_env env, napi_callback_info /*info*/) {
  bool ok = false;
  if (@available(macOS 13.3, *)) {
    @autoreleasepool {
      ASAuthorizationSingleSignOnProvider *provider =
          [ASAuthorizationSingleSignOnProvider authorizationProviderWithIdentityProviderURL:IdentityProvider()];
      ok = [provider canPerformAuthorization];
    }
  }
  napi_value v;
  napi_get_boolean(env, ok, &v);
  return v;
}

// headers(url, callback(err, headers)): asks the SSO extension for the sign-in headers for this URL.
napi_value Headers(napi_env env, napi_callback_info info) {
  size_t argc = 2;
  napi_value argv[2];
  napi_get_cb_info(env, info, &argc, argv, nullptr, nullptr);
  if (argc < 2) {
    napi_throw_type_error(env, nullptr, "headers(url, callback)");
    return nullptr;
  }
  size_t len = 0;
  if (napi_get_value_string_utf8(env, argv[0], nullptr, 0, &len) != napi_ok) {
    napi_throw_type_error(env, nullptr, "url must be a string");
    return nullptr;
  }
  std::string url(len, '\0');
  napi_get_value_string_utf8(env, argv[0], &url[0], len + 1, &len);

  napi_value name;
  napi_create_string_utf8(env, "entraSsoHeaders", NAPI_AUTO_LENGTH, &name);
  napi_threadsafe_function tsfn;
  if (napi_create_threadsafe_function(env, argv[1], nullptr, name, 0, 1, nullptr, nullptr, nullptr, CallJs, &tsfn) != napi_ok) {
    napi_throw_error(env, nullptr, "cannot create callback");
    return nullptr;
  }

  if (@available(macOS 13.3, *)) {
    @autoreleasepool {
      ASAuthorizationSingleSignOnProvider *provider =
          [ASAuthorizationSingleSignOnProvider authorizationProviderWithIdentityProviderURL:IdentityProvider()];
      if (![provider canPerformAuthorization]) {
        Result *r = new Result();
        r->error = "no SSO extension for Microsoft sign-in on this Mac, or it does not allow this app";
        napi_call_threadsafe_function(tsfn, r, napi_tsfn_blocking);
        napi_release_threadsafe_function(tsfn, napi_tsfn_release);
        return nullptr;
      }
      ASAuthorizationSingleSignOnRequest *request = [provider createRequest];
      request.requestedOperation = @"get_sso_cookies";
      request.userInterfaceEnabled = NO;
      request.authorizationOptions = @[
        [NSURLQueryItem queryItemWithName:@"sso_url" value:[NSString stringWithUTF8String:url.c_str()]],
        [NSURLQueryItem queryItemWithName:@"types_of_header" value:@"0"],
        // From Microsoft's MSAL sample, as Firefox uses it.
        [NSURLQueryItem queryItemWithName:@"broker_key" value:@"kSiiehqi0sbYWxT2zOmV-rv8B3QRNsUKcU3YPc122121"],
        [NSURLQueryItem queryItemWithName:@"msg_protocol_ver" value:@"4"],
      ];
      VTEntraRequest *delegate = [[VTEntraRequest alloc] init];
      delegate.tsfn = tsfn;
      delegate.controller = [[ASAuthorizationController alloc] initWithAuthorizationRequests:@[ request ]];
      delegate.controller.delegate = delegate;
      delegate.keepAlive = delegate;
      [delegate.controller performRequests];
    }
  } else {
    Result *r = new Result();
    r->error = "needs macOS 13.3 or newer";
    napi_call_threadsafe_function(tsfn, r, napi_tsfn_blocking);
    napi_release_threadsafe_function(tsfn, napi_tsfn_release);
  }
  return nullptr;
}

napi_value Init(napi_env env, napi_value exports) {
  napi_property_descriptor props[] = {
      {"available", nullptr, Available, nullptr, nullptr, nullptr, napi_default, nullptr},
      {"headers", nullptr, Headers, nullptr, nullptr, nullptr, napi_default, nullptr},
  };
  napi_define_properties(env, exports, 2, props);
  return exports;
}

}  // namespace

NAPI_MODULE(NODE_GYP_MODULE_NAME, Init)
