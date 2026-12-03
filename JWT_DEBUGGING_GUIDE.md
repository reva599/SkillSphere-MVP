# JWT Authentication & File Upload Debugging Guide

## ✅ What Was Fixed

### **Frontend (React)**
1. **Enhanced Axios Interceptor**: Now properly handles FormData with JWT tokens
2. **Token Persistence**: Stores token in localStorage after login
3. **Header Management**: FormData requests now include Authorization header
4. **Error Handling**: Added debugging logs and specific error messages
5. **Token Validation**: Checks for missing token before upload attempt

### **Backend (Express)**
1. **Enhanced Auth Middleware**: Better logging and error messages
2. **Token Verification**: Proper JWT validation with detailed feedback
3. **Multer Integration**: File upload middleware works with authentication
4. **Error Logging**: Console logs for debugging JWT issues

---

## 🔍 **Troubleshooting Checklist**

### **Step 1: Verify Token is Stored**
```javascript
// Open browser DevTools (F12)
// Go to Application → Local Storage
// Look for key: "token"
// Should see something like: "eyJhbGciOiJIUzI1NiIs..."

// Or run in console:
console.log(localStorage.getItem('token'));
```

### **Step 2: Check Token Format**
```javascript
// Token should be in format: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
// Base64 encoded JWT with 3 parts separated by dots: xxx.yyy.zzz

// Decode token to check contents:
const token = localStorage.getItem('token');
const decoded = JSON.parse(atob(token.split('.')[1]));
console.log('Decoded token:', decoded);
// Should show: { id: "...", email: "...", iat: ..., exp: ... }
```

### **Step 3: Verify Login Response**
After login, check network tab:
```json
{
  "success": true,
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": "user123",
    "email": "user@example.com",
    "name": "John Doe"
  }
}
```

### **Step 4: Check Authorization Header**
```javascript
// In browser DevTools → Network tab → Upload Project request
// Headers should show:
// Authorization: Bearer eyJhbGciOiJIUzI1NiIs...
// Content-Type: multipart/form-data; boundary=...

// Test manually:
const token = localStorage.getItem('token');
const response = await fetch('http://localhost:5000/api/projects', {
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${token}`
    // DO NOT set Content-Type for FormData!
  },
  body: formData
});
```

---

## 🚨 **Common "Invalid Token" Errors & Solutions**

| Error | Cause | Solution |
|-------|-------|----------|
| "No token provided" | Not logged in | Redirect to login page |
| "Invalid token" | Token expired | Implement token refresh logic |
| "Invalid token: jwt malformed" | Token format wrong | Check token has 3 parts separated by dots |
| "Invalid token: invalid signature" | Wrong JWT_SECRET | Verify JWT_SECRET in .env matches frontend |
| "Invalid token: User not found" | User was deleted from in-memory storage | Re-login to create new session |

---

## 🔧 **Backend Configuration** (`server/.env`)

```env
# JWT Configuration
JWT_SECRET=your-super-secret-key-change-this-in-production
JWT_EXPIRY=7d

# API Configuration
NODE_ENV=development
PORT=5000

# Frontend CORS
CLIENT_URLS=http://localhost:5173,http://localhost:5174

# MongoDB (optional)
MONGODB_URI=mongodb+srv://...
```

---

## 📝 **Server.js Middleware Order** (CRITICAL!)

```javascript
// CORRECT ORDER:
app.use(express.json({ limit: "500mb" }));
app.use(express.urlencoded({ limit: "500mb", extended: true }));
app.use(cors());
app.use(morgan("combined"));

// Routes with authentication
app.use("/api/auth", authRoutes); // Public routes
app.use("/api/projects", projectRoutes); // Protected with requireAuth
```

---

## 🐛 **Debugging Steps**

### **1. Enable Console Logging**
Add to `server/middleware/authMiddleware.js`:
```javascript
console.log('[AUTH] Authorization header:', authHeader ? 'Present' : 'Missing');
console.log('[AUTH] Token extracted:', token ? token.substring(0, 20) + '...' : 'None');
```

### **2. Test with Postman**
1. POST to `http://localhost:5000/api/auth/login`
2. Body: `{ "email": "test@example.com", "password": "password" }`
3. Copy returned token
4. POST to `http://localhost:5000/api/projects`
5. Headers: `Authorization: Bearer <token>`
6. Body: FormData with files

### **3. Frontend Debugging**
In `UploadProject.jsx`, before submit:
```javascript
const token = localStorage.getItem('token');
console.log('Token available:', !!token);
console.log('Upload files count:', uploadedFiles.length);
console.log('FormData prepared:', formData);
```

---

## ⚙️ **Token Refresh Logic** (Optional but Recommended)

Add to `api.js`:
```javascript
const REFRESH_THRESHOLD = 5 * 60 * 1000; // 5 minutes

API.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status === 401) {
      // Token expired
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      
      // Optional: Redirect to login
      window.location.href = '/auth?redirect=' + window.location.pathname;
    }
    return Promise.reject(error);
  }
);
```

---

## 🔐 **Production Security Checklist**

- [ ] Change `JWT_SECRET` to a strong random string
- [ ] Use HTTPS only (not HTTP)
- [ ] Set token expiry to reasonable time (7 days)
- [ ] Implement token refresh endpoint
- [ ] Use httpOnly cookies instead of localStorage (if possible)
- [ ] Add rate limiting to login endpoint
- [ ] Remove console.log statements from auth middleware
- [ ] Enable CORS only for trusted origins

---

## 📞 **Still Getting "Invalid Token"?**

Check these in order:
1. ✅ User is logged in (check localStorage for token)
2. ✅ Token has correct format (3 parts with dots)
3. ✅ Authorization header is sent (check network tab)
4. ✅ JWT_SECRET matches frontend/backend
5. ✅ Token not expired (decode and check `exp` timestamp)
6. ✅ User still exists in-memory (re-login if needed)

---

## 📊 **Network Request Example**

```
POST /api/projects HTTP/1.1
Host: localhost:5000
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
Content-Type: multipart/form-data; boundary=----WebKitFormBoundary...

------WebKitFormBoundary...
Content-Disposition: form-data; name="title"

My Cool Project
------WebKitFormBoundary...
```

---

## 🎯 **Quick Test Commands**

```bash
# Test login
curl -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"password"}'

# Test protected endpoint (replace TOKEN)
curl -X GET http://localhost:5000/api/projects/user \
  -H "Authorization: Bearer TOKEN"

# Check server logs
node server.js # Watch for [AUTH] debug messages
```

---

**Last Updated**: April 23, 2026
**Status**: ✅ Ready for Testing
