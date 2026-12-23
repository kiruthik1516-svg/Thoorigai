# Role permissions

> Generated from `lib/auth/permissions.ts` by `pnpm docs:permissions`. Do not edit this table by hand.

| Resource     | Admin                                                      | Moderator                    | Staff                        | Pending |
| ------------ | ---------------------------------------------------------- | ---------------------------- | ---------------------------- | ------- |
| students     | read, create, update, delete, issue, grade, export, manage | read, create, update         | read, create, update         | —       |
| payments     | read, create, update, delete, issue, grade, export, manage | read, create                 | —                            | —       |
| courses      | read, create, update, delete, issue, grade, export, manage | read, create, update         | —                            | —       |
| certificates | read, create, update, delete, issue, grade, export, manage | read, create                 | —                            | —       |
| attendance   | read, create, update, delete, issue, grade, export, manage | read, create, update         | read, create, update         | —       |
| assessments  | read, create, update, delete, issue, grade, export, manage | read, create, update, grade  | read, create, update, grade  | —       |
| materials    | read, create, update, delete, issue, grade, export, manage | read, create, update, delete | read, create, update, delete | —       |
| audit        | read, create, update, delete, issue, grade, export, manage | —                            | —                            | —       |
| reports      | read, create, update, delete, issue, grade, export, manage | read, export                 | read, export                 | —       |
| gst          | read, create, update, delete, issue, grade, export, manage | read                         | —                            | —       |
| users        | read, create, update, delete, issue, grade, export, manage | read, create, update         | —                            | —       |
| verification | read, create, update, delete, issue, grade, export, manage | —                            | —                            | —       |
| catalog      | read, create, update, delete, issue, grade, export, manage | read, create, update, delete | —                            | —       |
| brand        | read, create, update, delete, issue, grade, export, manage | —                            | —                            | —       |
| updates      | read, create, update, delete, issue, grade, export, manage | read, create, manage         | read, create                 | —       |
| signatures   | read, create, update, delete, issue, grade, export, manage | —                            | —                            | —       |
| calendar     | read, create, update, delete, issue, grade, export, manage | read, create, update, delete | read                         | —       |
