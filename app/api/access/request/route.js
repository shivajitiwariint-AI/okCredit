import {protectedRoute,requireAuthenticatedUser,input,json,userRequests,requestAccess} from "../../../../lib/access";
export const GET=protectedRoute(requireAuthenticatedUser,async(req,user)=>json({requests:await userRequests(user.id)}));
export const POST=protectedRoute(requireAuthenticatedUser,async(req,user)=>json(await requestAccess(user,await input(req))));
