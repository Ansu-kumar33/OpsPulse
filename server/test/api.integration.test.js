import assert from "node:assert/strict";
import test from "node:test";
import { app } from "../app.js";
import { connectDB, disconnectDB } from "../config/db.js";
import { loadEnv } from "../config/env.js";
import Activity from "../models/Activity.js";
import Incident from "../models/Incident.js";
import Service from "../models/Service.js";
import TeamMember from "../models/TeamMember.js";

let databaseConfigured = false;
try {
  loadEnv();
  databaseConfigured = true;
} catch {
  databaseConfigured = false;
}

test(
  "MongoDB API supports service and incident CRUD, filters, validation and live dashboard data",
  { skip: !databaseConfigured && "MONGO_URI is not configured in server/.env" },
  async () => {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const serviceName = `API integration service ${suffix}`;
    let server;
    let serviceId;
    let secondServiceId;
    let incidentId;
    let secondIncidentId;
    let memberId;
    const testEntityIds = [];

    try {
      await connectDB();
      server = app.listen(0);
      await new Promise((resolve) => server.once("listening", resolve));
      const baseUrl = `http://127.0.0.1:${server.address().port}/api`;
      const call = (path, options = {}) =>
        fetch(`${baseUrl}${path}`, {
          ...options,
          headers: {
            "content-type": "application/json",
            ...options.headers,
          },
        });
      const getDashboard = async () => {
        const response = await call("/dashboard");
        assert.equal(response.status, 200);
        return response.json();
      };

      const baselineDashboard = await getDashboard();
      const baselineServices = baselineDashboard.services;

      const memberResponse = await call("/team-members", {
        method: "POST",
        body: JSON.stringify({ name: `Ops member ${suffix}` }),
      });
      assert.equal(memberResponse.status, 201);
      const member = await memberResponse.json();
      memberId = member._id;
      testEntityIds.push(memberId);
      const duplicateMemberResponse = await call("/team-members", {
        method: "POST",
        body: JSON.stringify({ name: `OPS MEMBER ${suffix}` }),
      });
      assert.equal(duplicateMemberResponse.status, 409);
      assert.equal((await call("/team-members")).status, 200);

      const invalidCreate = await call("/services", {
        method: "POST",
        body: JSON.stringify({ name: " " }),
      });
      assert.equal(invalidCreate.status, 400);
      const invalidDescription = await call("/services", {
        method: "POST",
        body: JSON.stringify({ name: `Invalid description ${suffix}`, description: 1 }),
      });
      assert.equal(invalidDescription.status, 400);

      const serviceResponse = await call("/services", {
        method: "POST",
        body: JSON.stringify({
          name: serviceName,
          description: `Description searchable ${suffix}`,
          status: "operational",
        }),
      });
      assert.equal(serviceResponse.status, 201);
      const service = await serviceResponse.json();
      serviceId = service._id;
      testEntityIds.push(serviceId);
      assert.equal(service.name, serviceName);
      assert.equal(service.description, `Description searchable ${suffix}`);
      assert.equal(service.status, "operational");

      const secondServiceResponse = await call("/services", {
        method: "POST",
        body: JSON.stringify({
          name: `Second API integration service ${suffix}`,
          status: "degraded",
        }),
      });
      assert.equal(secondServiceResponse.status, 201);
      secondServiceId = (await secondServiceResponse.json())._id;
      testEntityIds.push(secondServiceId);

      const duplicateResponse = await call("/services", {
        method: "POST",
        body: JSON.stringify({
          name: serviceName.toUpperCase(),
          description: "Duplicate",
          status: "operational",
        }),
      });
      assert.equal(duplicateResponse.status, 409);

      const duplicateRename = await call(`/services/${serviceId}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: `Second API integration service ${suffix}`.toUpperCase(),
        }),
      });
      assert.equal(duplicateRename.status, 409);
      assert.equal(
        (await call(`/services/${secondServiceId}`, { method: "DELETE" })).status,
        204,
      );
      secondServiceId = undefined;

      const afterCreateDashboard = await getDashboard();
      assert.equal(afterCreateDashboard.services.total, baselineServices.total + 1);
      assert.equal(
        afterCreateDashboard.services.operational,
        baselineServices.operational + 1,
      );
      assert.equal(afterCreateDashboard.services.degraded, baselineServices.degraded);
      assert.equal(afterCreateDashboard.services.down, baselineServices.down);

      const renameResponse = await call(`/services/${serviceId}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: `Renamed integration service ${suffix}`,
          description: `Updated description searchable ${suffix}`,
        }),
      });
      assert.equal(renameResponse.status, 200);
      const renamedService = await renameResponse.json();
      assert.equal(renamedService.name, `Renamed integration service ${suffix}`);
      assert.equal(
        renamedService.description,
        `Updated description searchable ${suffix}`,
      );

      for (const [status, expectedKey] of [
        ["operational", "operational"],
        ["degraded", "degraded"],
        ["down", "down"],
      ]) {
        const updateResponse = await call(`/services/${serviceId}`, {
          method: "PATCH",
          body: JSON.stringify({ status }),
        });
        assert.equal(updateResponse.status, 200);
        assert.equal((await updateResponse.json()).status, status);

        const dashboard = await getDashboard();
        const expectedServices = {
          ...baselineServices,
          total: baselineServices.total + 1,
          operational: baselineServices.operational,
          degraded: baselineServices.degraded,
          down: baselineServices.down,
        };
        expectedServices[expectedKey] += 1;
        assert.equal(dashboard.services.total, expectedServices.total);
        assert.equal(dashboard.services.operational, expectedServices.operational);
        assert.equal(dashboard.services.degraded, expectedServices.degraded);
        assert.equal(dashboard.services.down, expectedServices.down);
      }

      const nameSearchResponse = await call(
        `/services?search=${encodeURIComponent(suffix)}`,
      );
      assert.equal(nameSearchResponse.status, 200);
      const nameSearchResults = await nameSearchResponse.json();
      assert.ok(nameSearchResults.some((item) => item._id === serviceId));

      const descriptionSearchResponse = await call(
        `/services?search=${encodeURIComponent(`Updated description searchable ${suffix}`)}`,
      );
      assert.equal(descriptionSearchResponse.status, 200);
      const descriptionSearchResults = await descriptionSearchResponse.json();
      assert.ok(descriptionSearchResults.some((item) => item._id === serviceId));

      for (const status of ["operational", "degraded", "down"]) {
        const statusUpdateResponse = await call(`/services/${serviceId}`, {
          method: "PATCH",
          body: JSON.stringify({ status }),
        });
        assert.equal(statusUpdateResponse.status, 200);

        const filterResponse = await call(`/services?status=${status}`);
        assert.equal(filterResponse.status, 200);
        const filteredServices = await filterResponse.json();
        assert.ok(
          filteredServices.some(
            (item) => item._id === serviceId && item.status === status,
          ),
        );
      }

      const invalidReference = await call("/incidents", {
        method: "POST",
        body: JSON.stringify({
          title: "Invalid reference",
          description: "This must not be stored",
          service: "000000000000000000000000",
        }),
      });
      assert.equal(invalidReference.status, 400);
      const invalidAssignee = await call("/incidents", {
        method: "POST",
        body: JSON.stringify({
          title: "Invalid assignee",
          description: "This must not be stored",
          service: serviceId,
          assignedTo: "000000000000000000000000",
        }),
      });
      assert.equal(invalidAssignee.status, 400);
      for (const invalidPayload of [
        { title: " ", description: "Valid description", service: serviceId },
        { title: "Valid title", description: " ", service: serviceId },
        {
          title: "Invalid severity",
          description: "Valid description",
          severity: "urgent",
          service: serviceId,
        },
        {
          title: "Invalid status",
          description: "Valid description",
          status: "closed",
          service: serviceId,
        },
      ]) {
        const response = await call("/incidents", {
          method: "POST",
          body: JSON.stringify(invalidPayload),
        });
        assert.equal(response.status, 400);
      }

      const incidentResponse = await call("/incidents", {
        method: "POST",
        body: JSON.stringify({
          title: `API incident ${suffix}`,
          description: "Created by the API integration test",
          severity: "critical",
          service: serviceId,
        }),
      });
      assert.equal(incidentResponse.status, 201);
      const incident = await incidentResponse.json();
      incidentId = incident._id;
      testEntityIds.push(incidentId);
      assert.equal(incident.status, "open");
      assert.equal(incident.service._id, serviceId);

      await new Promise((resolve) => setTimeout(resolve, 15));
      const secondIncidentResponse = await call("/incidents", {
        method: "POST",
        body: JSON.stringify({
          title: `Newest API incident ${suffix}`,
          description: "Second integration incident",
          severity: "critical",
          service: serviceId,
        }),
      });
      assert.equal(secondIncidentResponse.status, 201);
      const secondIncident = await secondIncidentResponse.json();
      secondIncidentId = secondIncident._id;
      testEntityIds.push(secondIncidentId);

      const dashboardAfterSecondIncident = await getDashboard();
      assert.equal(
        dashboardAfterSecondIncident.openIncidents,
        baselineDashboard.openIncidents + 2,
      );
      assert.equal(
        dashboardAfterSecondIncident.incidentCounts.total,
        baselineDashboard.incidentCounts.total + 2,
      );
      assert.equal(
        dashboardAfterSecondIncident.incidentCounts.critical,
        baselineDashboard.incidentCounts.critical + 2,
      );
      assert.equal(
        dashboardAfterSecondIncident.incidentStatus.open,
        baselineDashboard.incidentStatus.open + 2,
      );
      assert.equal(dashboardAfterSecondIncident.incidentTrends.length, 30);
      assert.ok(
        dashboardAfterSecondIncident.incidentTrends.every(
          (bucket) => /^\d{4}-\d{2}-\d{2}$/.test(bucket.date),
        ),
      );
      const currentDay = new Date().toISOString().slice(0, 10);
      const baselineCurrentDayCount =
        baselineDashboard.incidentTrends.find((bucket) => bucket.date === currentDay)?.count ?? 0;
      assert.equal(
        dashboardAfterSecondIncident.incidentTrends.find((bucket) => bucket.date === currentDay)
          .count,
        baselineCurrentDayCount + 2,
      );

      const linkedServiceResponse = await call(`/services/${serviceId}`);
      assert.equal(linkedServiceResponse.status, 200);
      const linkedService = await linkedServiceResponse.json();
      assert.equal(linkedService.linkedIncidentCount, 2);
      const listedServicesResponse = await call(
        `/services?search=${encodeURIComponent(suffix)}`,
      );
      assert.equal(listedServicesResponse.status, 200);
      const listedServices = await listedServicesResponse.json();
      assert.equal(
        listedServices.find((item) => item._id === serviceId).linkedIncidentCount,
        2,
      );

      const serviceConflict = await call(`/services/${serviceId}`, { method: "DELETE" });
      assert.equal(serviceConflict.status, 409);
      assert.ok(await Service.exists({ _id: serviceId }));

      const filteredIncidents = await call(
        `/incidents?search=${encodeURIComponent(suffix)}&severity=critical&status=open`,
      );
      assert.equal(filteredIncidents.status, 200);
      const foundIncidents = await filteredIncidents.json();
      assert.equal(foundIncidents.some((item) => item._id === incidentId), true);

      const newestFilteredResponse = await call(
        `/incidents?search=${encodeURIComponent(suffix)}&severity=critical&status=open`,
      );
      const newestFilteredIncidents = await newestFilteredResponse.json();
      assert.equal(newestFilteredIncidents[0]._id, secondIncidentId);
      assert.equal(newestFilteredIncidents[1]._id, incidentId);

      const assignIncidentResponse = await call(`/incidents/${incidentId}`, {
        method: "PATCH",
        body: JSON.stringify({ assignedTo: memberId }),
      });
      assert.equal(assignIncidentResponse.status, 200);
      assert.equal((await assignIncidentResponse.json()).assignedTo._id, memberId);
      const assignedFilterResponse = await call(`/incidents?assignedTo=${memberId}`);
      assert.ok(
        (await assignedFilterResponse.json()).some((item) => item._id === incidentId),
      );
      const unassignedFilterResponse = await call("/incidents?assignedTo=unassigned");
      assert.ok(
        (await unassignedFilterResponse.json()).some(
          (item) => item._id === secondIncidentId,
        ),
      );
      assert.equal(
        (await call(`/team-members/${memberId}`, { method: "DELETE" })).status,
        409,
      );

      const secondIncidentDelete = await call(`/incidents/${secondIncidentId}`, {
        method: "DELETE",
      });
      assert.equal(secondIncidentDelete.status, 204);
      secondIncidentId = undefined;

      const linkedServiceAfterDelete = await call(`/services/${serviceId}`);
      const linkedServiceAfterDeleteData = await linkedServiceAfterDelete.json();
      assert.equal(linkedServiceAfterDeleteData.linkedIncidentCount, 1);

      const serviceUpdate = await call(`/services/${serviceId}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "down" }),
      });
      assert.equal((await serviceUpdate.json()).status, "down");

      const inProgressUpdate = await call(`/incidents/${incidentId}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "in_progress" }),
      });
      assert.equal(inProgressUpdate.status, 200);
      assert.equal((await inProgressUpdate.json()).status, "in_progress");
      const persistedInProgress = await call(`/incidents/${incidentId}`);
      assert.equal((await persistedInProgress.json()).status, "in_progress");
      const severityUpdate = await call(`/incidents/${incidentId}`, {
        method: "PATCH",
        body: JSON.stringify({ severity: "high" }),
      });
      assert.equal(severityUpdate.status, 200);
      assert.equal((await severityUpdate.json()).severity, "high");

      const detailUpdate = await call(`/incidents/${incidentId}`, {
        method: "PATCH",
        body: JSON.stringify({
          description: `Updated incident description ${suffix}`,
        }),
      });
      assert.equal(detailUpdate.status, 200);

      const incidentUpdate = await call(`/incidents/${incidentId}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "resolved" }),
      });
      const updatedIncident = await incidentUpdate.json();
      assert.equal(incidentUpdate.status, 200);
      assert.equal(updatedIncident.status, "resolved");
      assert.ok(updatedIncident.resolvedAt);
      const persistedIncidentResponse = await call(`/incidents/${incidentId}`);
      assert.equal(persistedIncidentResponse.status, 200);
      assert.equal((await persistedIncidentResponse.json()).status, "resolved");
      const resolvedFilterResponse = await call(
        `/incidents?search=${encodeURIComponent(suffix)}&severity=high&status=resolved`,
      );
      assert.equal(resolvedFilterResponse.status, 200);
      assert.ok(
        (await resolvedFilterResponse.json()).some((item) => item._id === incidentId),
      );

      const dashboard = await getDashboard();
      assert.equal(dashboard.services.total, baselineServices.total + 1);
      assert.equal(dashboard.services.down, baselineServices.down + 1);
      assert.equal(
        dashboard.recentIncidents.some((item) => item._id === incidentId),
        true,
      );
      assert.equal(
        dashboard.openIncidents,
        baselineDashboard.openIncidents,
      );
      const recentResolved = dashboard.recentIncidents.find(
        (item) => item._id === incidentId,
      );
      assert.equal(recentResolved.status, "resolved");
      assert.equal(dashboard.incidentCounts.resolved, baselineDashboard.incidentCounts.resolved + 1);
      assert.equal(dashboard.incidentCounts.open, baselineDashboard.incidentCounts.open);
      assert.equal(dashboard.incidentSeverity.high, baselineDashboard.incidentSeverity.high + 1);
      assert.equal(dashboard.incidentStatus.resolved, baselineDashboard.incidentStatus.resolved + 1);

      const incidentDetailsResponse = await call(`/incidents/${incidentId}`);
      assert.equal(incidentDetailsResponse.status, 200);
      const incidentDetails = await incidentDetailsResponse.json();
      assert.ok(incidentDetails.timeline.length >= 5);
      assert.ok(
        incidentDetails.timeline.some((event) => event.action === "incident.assigned"),
      );
      assert.ok(
        incidentDetails.timeline.some((event) => event.action === "incident.status_changed"),
      );
      assert.ok(
        incidentDetails.timeline.some((event) => event.action === "incident.severity_changed"),
      );
      assert.ok(
        incidentDetails.timeline.every(
          (event, index, events) =>
            index === 0 ||
            new Date(events[index - 1].createdAt) <= new Date(event.createdAt),
        ),
      );

      const activitySearchResponse = await call(
        `/activities?entityType=incident&search=${encodeURIComponent(suffix)}&limit=1&page=1`,
      );
      assert.equal(activitySearchResponse.status, 200);
      const activitySearch = await activitySearchResponse.json();
      assert.equal(activitySearch.activities.length, 1);
      assert.ok(activitySearch.pagination.total >= 5);
      assert.ok(activitySearch.pagination.totalPages >= 1);
      const statusActivityResponse = await call(
        "/activities?entityType=incident&action=incident.status_changed",
      );
      assert.equal(statusActivityResponse.status, 200);
      assert.ok(
        (await statusActivityResponse.json()).activities.some(
          (event) => event.entityId === incidentId,
        ),
      );
      const updateActivityResponse = await call(
        "/activities?entityType=incident&action=incident.updated",
      );
      assert.ok(
        (await updateActivityResponse.json()).activities.some(
          (event) => event.entityId === incidentId,
        ),
      );
      const serviceActivityResponse = await call(
        `/activities?entityType=service&search=${encodeURIComponent(serviceName)}`,
      );
      assert.equal(serviceActivityResponse.status, 200);
      assert.ok(
        (await serviceActivityResponse.json()).activities.some(
          (event) => event.action === "service.created",
        ),
      );

      const incidentDelete = await call(`/incidents/${incidentId}`, { method: "DELETE" });
      assert.equal(incidentDelete.status, 204);
      const incidentDeletedActivity = await call(
        `/activities?entityType=incident&action=incident.deleted&search=${encodeURIComponent(suffix)}`,
      );
      assert.ok((await incidentDeletedActivity.json()).activities.some(
        (event) => event.entityId === incidentId,
      ));
      incidentId = undefined;

      const serviceDelete = await call(`/services/${serviceId}`, { method: "DELETE" });
      assert.equal(serviceDelete.status, 204);
      const serviceDeletedActivity = await call(
        "/activities?entityType=service&action=service.deleted",
      );
      assert.ok((await serviceDeletedActivity.json()).activities.some(
        (event) => event.entityId === serviceId,
      ));
      serviceId = undefined;

      assert.equal((await call(`/team-members/${memberId}`, { method: "DELETE" })).status, 204);
      memberId = undefined;

      const afterDeleteDashboard = await getDashboard();
      assert.equal(afterDeleteDashboard.services.total, baselineServices.total);
      assert.equal(
        afterDeleteDashboard.services.operational,
        baselineServices.operational,
      );
      assert.equal(afterDeleteDashboard.services.degraded, baselineServices.degraded);
      assert.equal(afterDeleteDashboard.services.down, baselineServices.down);
      assert.equal(
        afterDeleteDashboard.openIncidents,
        baselineDashboard.openIncidents,
      );
    } finally {
      if (server) {
        await new Promise((resolve, reject) => {
          server.close((error) => (error ? reject(error) : resolve()));
        });
      }
      if (serviceId) {
        await Incident.deleteMany({ service: serviceId });
        await Service.deleteOne({ _id: serviceId });
      }
      if (secondServiceId) await Service.deleteOne({ _id: secondServiceId });
      if (incidentId) await Incident.deleteOne({ _id: incidentId });
      if (secondIncidentId) await Incident.deleteOne({ _id: secondIncidentId });
      if (memberId) {
        await Incident.updateMany({ assignedTo: memberId }, { $set: { assignedTo: null } });
        await TeamMember.deleteOne({ _id: memberId });
      }
      if (testEntityIds.length > 0) {
        await Activity.deleteMany({ entityId: { $in: testEntityIds } });
      }
      await disconnectDB();
    }
  },
);

test(
  "Incident updates store exactly one appropriate activity record per change",
  { skip: !databaseConfigured && "MONGO_URI is not configured in server/.env" },
  async () => {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    let server;
    let serviceId;
    let incidentId;
    let memberId;

    try {
      await connectDB();
      server = app.listen(0);
      await new Promise((resolve) => server.once("listening", resolve));
      const baseUrl = `http://127.0.0.1:${server.address().port}/api`;
      const call = (path, options = {}) =>
        fetch(`${baseUrl}${path}`, {
          ...options,
          headers: {
            "content-type": "application/json",
            ...options.headers,
          },
        });

      const memberResponse = await call("/team-members", {
        method: "POST",
        body: JSON.stringify({ name: `Activity member ${suffix}` }),
      });
      assert.equal(memberResponse.status, 201);
      memberId = (await memberResponse.json())._id;

      const serviceResponse = await call("/services", {
        method: "POST",
        body: JSON.stringify({
          name: `Activity service ${suffix}`,
          status: "operational",
        }),
      });
      assert.equal(serviceResponse.status, 201);
      serviceId = (await serviceResponse.json())._id;

      const incidentResponse = await call("/incidents", {
        method: "POST",
        body: JSON.stringify({
          title: `Activity incident ${suffix}`,
          description: "Activity integration incident",
          severity: "critical",
          status: "open",
          service: serviceId,
        }),
      });
      assert.equal(incidentResponse.status, 201);
      incidentId = (await incidentResponse.json())._id;
      await Activity.deleteMany({ entityType: "incident", entityId: incidentId });

      const patchAndRead = async (body) => {
        const response = await call(`/incidents/${incidentId}`, {
          method: "PATCH",
          body: JSON.stringify(body),
        });
        assert.equal(response.status, 200);
        return Activity.find({
          entityType: "incident",
          entityId: incidentId,
        })
          .sort({ createdAt: 1, _id: 1 })
          .lean();
      };

      let activities = await patchAndRead({ status: "in_progress" });
      assert.deepEqual(activities.map((activity) => activity.action), [
        "incident.status_changed",
      ]);

      await Activity.deleteMany({ entityType: "incident", entityId: incidentId });
      activities = await patchAndRead({ severity: "high" });
      assert.deepEqual(activities.map((activity) => activity.action), [
        "incident.severity_changed",
      ]);

      await Activity.deleteMany({ entityType: "incident", entityId: incidentId });
      activities = await patchAndRead({ assignedTo: memberId });
      assert.deepEqual(activities.map((activity) => activity.action), [
        "incident.assigned",
      ]);

      await Activity.deleteMany({ entityType: "incident", entityId: incidentId });
      activities = await patchAndRead({ status: "resolved" });
      assert.deepEqual(activities.map((activity) => activity.action), [
        "incident.status_changed",
        "incident.resolved",
      ]);
      assert.equal(
        activities.filter((activity) => activity.action === "incident.resolved").length,
        1,
      );
      assert.equal(
        activities.filter((activity) => activity.action === "incident.updated").length,
        0,
      );

      await Activity.deleteMany({ entityType: "incident", entityId: incidentId });
      activities = await patchAndRead({ title: `Updated activity incident ${suffix}` });
      assert.deepEqual(activities.map((activity) => activity.action), [
        "incident.updated",
      ]);

      await Activity.deleteMany({ entityType: "incident", entityId: incidentId });
      activities = await patchAndRead({
        title: `Multi-field activity incident ${suffix}`,
        status: "in_progress",
        severity: "medium",
        assignedTo: null,
      });
      assert.equal(
        activities.filter((activity) => activity.action === "incident.updated").length,
        0,
      );
      assert.equal(
        activities.filter((activity) => activity.action === "incident.resolved").length,
        0,
      );
      assert.deepEqual(
        activities.map((activity) => activity.action).sort(),
        [
          "incident.assigned",
          "incident.severity_changed",
          "incident.status_changed",
        ].sort(),
      );
    } finally {
      if (server) {
        await new Promise((resolve, reject) => {
          server.close((error) => (error ? reject(error) : resolve()));
        });
      }
      if (incidentId) await Incident.deleteOne({ _id: incidentId });
      if (memberId) {
        await TeamMember.deleteOne({ _id: memberId });
      }
      if (serviceId) await Service.deleteOne({ _id: serviceId });
      if (incidentId) {
        await Activity.deleteMany({ entityType: "incident", entityId: incidentId });
      }
      await disconnectDB();
    }
  },
);

test(
  "Incident pagination uses filters and total database counts",
  { skip: !databaseConfigured && "MONGO_URI is not configured in server/.env" },
  async () => {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    let server;
    let serviceId;
    const incidentIds = [];

    try {
      await connectDB();
      server = app.listen(0);
      await new Promise((resolve) => server.once("listening", resolve));
      const baseUrl = `http://127.0.0.1:${server.address().port}/api`;
      const call = (path, options = {}) =>
        fetch(`${baseUrl}${path}`, {
          ...options,
          headers: {
            "content-type": "application/json",
            ...options.headers,
          },
        });

      const serviceResponse = await call("/services", {
        method: "POST",
        body: JSON.stringify({
          name: `Pagination service ${suffix}`,
          status: "operational",
        }),
      });
      assert.equal(serviceResponse.status, 201);
      serviceId = (await serviceResponse.json())._id;

      for (const severity of ["low", "high", "high"]) {
        const incidentResponse = await call("/incidents", {
          method: "POST",
          body: JSON.stringify({
            title: `Pagination incident ${severity} ${suffix}`,
            description: "Temporary pagination integration incident",
            severity,
            status: "open",
            service: serviceId,
          }),
        });
        assert.equal(incidentResponse.status, 201);
        incidentIds.push((await incidentResponse.json())._id);
      }

      const firstPageResponse = await call(
        `/incidents?page=1&limit=1&search=${encodeURIComponent(suffix)}&severity=high`,
      );
      assert.equal(firstPageResponse.status, 200);
      const firstPage = await firstPageResponse.json();
      assert.equal(firstPage.incidents.length, 1);
      assert.equal(firstPage.pagination.page, 1);
      assert.equal(firstPage.pagination.limit, 1);
      assert.equal(firstPage.pagination.total, 2);
      assert.equal(firstPage.pagination.totalPages, 2);

      const secondPageResponse = await call(
        `/incidents?page=2&limit=1&search=${encodeURIComponent(suffix)}&severity=high`,
      );
      assert.equal(secondPageResponse.status, 200);
      const secondPage = await secondPageResponse.json();
      assert.equal(secondPage.incidents.length, 1);
      assert.notEqual(firstPage.incidents[0]._id, secondPage.incidents[0]._id);

      const invalidPage = await call("/incidents?page=0&limit=20");
      assert.equal(invalidPage.status, 400);
      const invalidLimit = await call("/incidents?page=1&limit=101");
      assert.equal(invalidLimit.status, 400);
    } finally {
      if (server) {
        await new Promise((resolve, reject) => {
          server.close((error) => (error ? reject(error) : resolve()));
        });
      }
      if (incidentIds.length > 0) {
        await Activity.deleteMany({ entityId: { $in: incidentIds } });
        await Incident.deleteMany({ _id: { $in: incidentIds } });
      }
      if (serviceId) await Service.deleteOne({ _id: serviceId });
      await disconnectDB();
    }
  },
);

test(
  "MongoDB API rejects duplicate names and invalid incident service references",
  { skip: !databaseConfigured && "MONGO_URI is not configured in server/.env" },
  async () => {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const name = `Unique service ${suffix}`;
    let server;
    let serviceId;

    try {
      await connectDB();
      server = app.listen(0);
      await new Promise((resolve) => server.once("listening", resolve));
      const baseUrl = `http://127.0.0.1:${server.address().port}/api`;

      const create = (serviceName, status) =>
        fetch(`${baseUrl}/services`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name: serviceName, status }),
        });
      const responses = await Promise.all([
        create(name, "operational"),
        create(name.toUpperCase(), "degraded"),
      ]);
      assert.deepEqual(
        responses.map((response) => response.status).sort(),
        [201, 409],
      );
      const createdResponse = responses.find((response) => response.status === 201);
      const duplicateResponse = responses.find((response) => response.status === 409);
      const service = await createdResponse.json();
      serviceId = service._id;
      assert.match((await duplicateResponse.json()).error, /already exists/i);
      assert.equal(await Service.countDocuments({ normalizedName: name.toLowerCase() }), 1);

      const invalidIncidentResponse = await fetch(`${baseUrl}/incidents`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title: "Invalid reference",
          description: "This incident references no service",
          severity: "high",
          status: "open",
          service: "000000000000000000000000",
        }),
      });
      assert.equal(invalidIncidentResponse.status, 400);
      const invalidIncidentBody = await invalidIncidentResponse.json();
      assert.match(invalidIncidentBody.error, /referenced service/i);
    } finally {
      if (server) {
        await new Promise((resolve, reject) => {
          server.close((error) => (error ? reject(error) : resolve()));
        });
      }
      if (serviceId) await Service.deleteOne({ _id: serviceId });
      await disconnectDB();
    }
  },
);
